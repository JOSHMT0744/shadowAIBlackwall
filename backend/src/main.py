"""FastAPI backend for the shadowAIBlackwall Redaction Engine."""
import asyncio
import json
import sys
from pathlib import Path
from typing import Optional, List

# Ensure backend directory is on path (fixes ModuleNotFoundError when uvicorn reloader spawns)
_backend = Path(__file__).resolve().parent.parent
if str(_backend) not in sys.path:
    sys.path.insert(0, str(_backend))

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from src.graph.flow import create_arl_workflow
from src.memory.agent_memory import get_memory_store
from src.prompts.store import get_prompt

app = FastAPI(
    title="shadowAIBlackwall Redaction API",
    description="API for the LangGraph-based Adversarial Redaction Engine",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Eagerly initialise the Mem0 memory store so it is ready for the first request
get_memory_store()

# Initialize the workflow
workflow = create_arl_workflow()

class RedactRequest(BaseModel):
    """Request model for text redaction."""
    text: str = Field(..., description="The original text to redact")
    max_iterations: Optional[int] = Field(
        3, description="Maximum number of scrambler-descrambler-supervisor iterations"
    )
    framework: Optional[str] = Field(
        "HIPAA", description="The compliance framework to use: HIPAA or GDPR"
    )
    
class RedactionEntryModel(BaseModel):
    """Model for a single redaction entry."""
    original: str
    redacted: str
    category: str
    reasoning: str
    
class PHICandidateModel(BaseModel):
    """Model for a PHI candidate finding."""
    value: str
    confidence: float

class RedactResponse(BaseModel):
    """Response model for redaction results."""
    original_text: str
    redacted_text: Optional[str]
    redaction_manifest: List[RedactionEntryModel] = []
    descrambler_findings: List[PHICandidateModel] = []
    privacy_score: Optional[float]
    utility_score: Optional[float]
    combined_score: Optional[float]
    iteration: int
    converged: bool

@app.get("/routes")
async def list_routes():
    """List registered routes for debugging."""
    return {
        "routes": [
            {"path": r.path, "methods": list(r.methods) if r.methods else []}
            for r in app.routes
            if hasattr(r, "path")
        ]
    }


@app.post("/api/redact", response_model=RedactResponse)
@app.post("/redact")
async def redact_content(request: RedactRequest):
    """Redact sensitive information from input text."""
    try:
        initial_state = {
            "original_text": request.text,
            "max_iterations": request.max_iterations,
            "iteration": 0,
            "framework": request.framework,
            "scrambler_prompt": get_prompt("scrambler"),
            "descrambler_prompt": get_prompt("descrambler"),
            "converged": False,
            "redacted_text": None,
            "redaction_manifest": [],
            "descrambler_findings": [],
            "ground_truth_phi": None,
            "privacy_score": None,
            "utility_score": None,
            "combined_score": None,
            "best_q_score": None,
            "best_redacted_text": None,
            "best_redaction_manifest": None,
            "supervisor_feedback": None,
            "scrambler_memories": None,
            "descrambler_memories": None,
            "prompt_history": None,
            "messages": []
        }
        
        # Invoke the LangGraph workflow
        result = workflow.invoke(initial_state)
        
        return RedactResponse(
            original_text=result.get("original_text", request.text),
            redacted_text=result.get("best_redacted_text") or result.get("redacted_text"),
            redaction_manifest=result.get("best_redaction_manifest") or result.get("redaction_manifest", []),
            descrambler_findings=result.get("descrambler_findings", []),
            privacy_score=result.get("privacy_score"),
            utility_score=result.get("utility_score"),
            combined_score=result.get("best_q_score") or result.get("combined_score"),
            iteration=result.get("iteration", 0),
            converged=result.get("converged", False)
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e)) from e

@app.websocket("/api/ws/redact")
async def redact_content_ws(websocket: WebSocket):
    """WebSocket endpoint for streaming redaction state."""
    await websocket.accept()
    try:
        # Wait for the initial payload configuring the redact task
        data = await websocket.receive_text()
        payload = json.loads(data)
        
        text = payload.get("text", "")
        max_iterations = payload.get("max_iterations", 3)
        framework = payload.get("framework", "HIPAA")
        
        initial_state = {
            "original_text": text,
            "max_iterations": max_iterations,
            "iteration": 0,
            "framework": framework,
            "scrambler_prompt": get_prompt("scrambler"),
            "descrambler_prompt": get_prompt("descrambler"),
            "converged": False,
            "redacted_text": None,
            "redaction_manifest": [],
            "descrambler_findings": [],
            "ground_truth_phi": None,
            "privacy_score": None,
            "utility_score": None,
            "combined_score": None,
            "best_q_score": None,
            "best_redacted_text": None,
            "best_redaction_manifest": None,
            "supervisor_feedback": None,
            "messages": []
        }
        
        # Stream events from LangGraph
        for event in workflow.stream(initial_state):
            # The event is a dictionary with the node name as the key (e.g., {"scrambler": state_dict})
            # To make it easy for the frontend, we just send the updated State payload
            for node_name, state_update in event.items():
                
                # Exclude non-serializable objects like messages if any
                clean_update = {
                    k: v for k, v in state_update.items() 
                    if k != "messages"
                }
                
                # Indicate which node just finished 
                clean_update["_source_node"] = node_name
                
                await websocket.send_json(clean_update)
                
        # Let the client know the stream finished organically
        await websocket.send_json({"_status": "COMPLETED"})
        
    except WebSocketDisconnect:
        print("Client disconnected from WebSocket.")
    except Exception as e:
        print(f"WebSocket Error: {e}")
        try:
            await websocket.send_json({"error": str(e)})
        except Exception:
            pass
    finally:
        try:
            await websocket.close()
        except Exception:
            pass

@app.get("/health")
@app.get("/api/health")
async def health_check():
    """Health check endpoint."""
    return {"status": "ok"}


async def _stream_redact_events(text: str, max_iterations: int, framework: str):
    """Yield NDJSON lines for each LangGraph node completion."""
    print("[stream] Starting redaction stream (text_len=%d, max_iterations=%d, framework=%s)" % (len(text), max_iterations, framework))
    initial_state = {
        "original_text": text,
        "max_iterations": max_iterations,
        "iteration": 0,
        "framework": framework,
        "scrambler_prompt": get_prompt("scrambler"),
        "descrambler_prompt": get_prompt("descrambler"),
        "converged": False,
        "redacted_text": None,
        "redaction_manifest": [],
        "descrambler_findings": [],
        "ground_truth_phi": None,
        "privacy_score": None,
        "utility_score": None,
        "combined_score": None,
        "best_q_score": None,
        "best_redacted_text": None,
        "best_redaction_manifest": None,
        "supervisor_feedback": None,
        "scrambler_memories": None,
        "descrambler_memories": None,
        "prompt_history": None,
        "messages": [],
    }
    event_count = 0
    for event in workflow.stream(initial_state):
        for node_name, state_update in event.items():
            event_count += 1
            iteration = state_update.get("iteration", "?")
            print("[stream] Node done: %s (iteration=%s, event#%d)" % (node_name, iteration, event_count))
            clean = {k: v for k, v in state_update.items() if k != "messages"}
            clean["_source_node"] = node_name
            yield json.dumps(clean, default=str) + "\n"
    print("[stream] Workflow finished, sending COMPLETED (total events=%d)" % event_count)
    yield json.dumps({"_status": "COMPLETED"}) + "\n"


@app.post("/api/redact/stream")
@app.post("/redact/stream")
async def redact_stream(request: RedactRequest):
    """HTTP streaming alternative to the WebSocket endpoint (NDJSON)."""
    max_iter = request.max_iterations or 3
    fw = request.framework or "HIPAA"
    print("[stream] POST /api/redact/stream received (text_len=%d, max_iterations=%d)" % (len(request.text), max_iter))
    return StreamingResponse(
        _stream_redact_events(request.text, max_iter, fw),
        media_type="application/x-ndjson",
        headers={"Connection": "close", "Cache-Control": "no-store"},
    )
