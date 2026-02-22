"""FastAPI backend for the shadowAIBlackwall Redaction Engine."""
import json
from typing import Optional, List
import os
from pathlib import Path

from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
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
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Eagerly initialise the Mem0 memory store so it is ready for the first request
get_memory_store()

# Initialize the workflow
workflow = create_arl_workflow()

# Ensure background jobs directory exists
JOBS_DIR = Path(__file__).resolve().parent.parent / "data" / "jobs"
JOBS_DIR.mkdir(parents=True, exist_ok=True)


class RedactRequest(BaseModel):
    """Request model for text redaction."""
    text: str = Field(..., description="The original text to redact")
    max_iterations: Optional[int] = Field(
        3, description="Maximum number of scrambler-descrambler-supervisor iterations"
    )
    framework: Optional[str] = Field(
        "HIPAA", description="The compliance framework to use: HIPAA or GDPR"
    )

class RedactAsyncRequest(BaseModel):
    """Request model for long-running async redaction."""
    doc_id: str = Field(..., description="Unique document ID to store the results")
    text: str = Field(..., description="The original text to redact")
    max_iterations: Optional[int] = Field(3)
    framework: Optional[str] = Field("HIPAA")

    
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

@app.post("/api/redact", response_model=RedactResponse)
async def redact_content(request: RedactRequest):
    """Redact sensitive information from input text."""
    try:
        initial_state = {
            "original_text": request.text,
            "max_iterations": request.max_iterations,
            "iteration": 0,
            "framework": request.framework,
            "redactor_prompt": get_prompt("scrambler"),
            "scraper_prompt": get_prompt("descrambler"),
            "converged": False,
            "redacted_text": None,
            "redaction_manifest": [],
            "scraper_findings": [],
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
            descrambler_findings=result.get("scraper_findings", []),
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
            "redactor_prompt": get_prompt("scrambler"),
            "scraper_prompt": get_prompt("descrambler"),
            "converged": False,
            "redacted_text": None,
            "redaction_manifest": [],
            "scraper_findings": [],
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

def run_redaction_job(doc_id: str, text: str, max_iterations: int, framework: str):
    """Background task to run the ARL workflow and save the result."""
    job_path = JOBS_DIR / f"{doc_id}.json"
    
    # Write initial state
    job_path.write_text(json.dumps({"status": "running", "iteration": 0}))
    
    try:
        initial_state = {
            "original_text": text,
            "max_iterations": max_iterations,
            "iteration": 0,
            "framework": framework,
            "redactor_prompt": get_prompt("scrambler"),
            "scraper_prompt": get_prompt("descrambler"),
            "converged": False,
            "redacted_text": None,
            "redaction_manifest": [],
            "scraper_findings": [],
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
        
        result = workflow.invoke(initial_state)
        
        # Serialize the final state
        redaction_manifest = result.get("best_redaction_manifest") or result.get("redaction_manifest", [])
        scraper_findings = result.get("scraper_findings", [])
        
        final_state = {
            "status": "completed",
            "original_text": result.get("original_text", text),
            "redacted_text": result.get("best_redacted_text") or result.get("redacted_text"),
            "redaction_manifest": [m if isinstance(m, dict) else (m.model_dump() if hasattr(m, "model_dump") else m.dict()) for m in redaction_manifest],
            "descrambler_findings": [f if isinstance(f, dict) else (f.model_dump() if hasattr(f, "model_dump") else f.dict()) for f in scraper_findings],
            "privacy_score": result.get("privacy_score"),
            "utility_score": result.get("utility_score"),
            "combined_score": result.get("best_q_score") or result.get("combined_score"),
            "iteration": result.get("iteration", 0),
            "converged": result.get("converged", False)
        }
        
        job_path.write_text(json.dumps(final_state))
    except Exception as e:
        job_path.write_text(json.dumps({"status": "failed", "error": str(e)}))

@app.post("/api/redact/async")
async def redact_content_async(request: RedactAsyncRequest, background_tasks: BackgroundTasks):
    """Trigger an async redaction job."""
    job_path = JOBS_DIR / f"{request.doc_id}.json"
    if job_path.exists():
        return {"message": "Job already exists", "doc_id": request.doc_id}
        
    background_tasks.add_task(
        run_redaction_job, 
        request.doc_id, 
        request.text, 
        request.max_iterations, 
        request.framework
    )
    return {"message": "Job accepted", "doc_id": request.doc_id}

@app.get("/api/redact/status/{doc_id}")
async def get_redact_status(doc_id: str):
    """Check the status of an async redaction job."""
    job_path = JOBS_DIR / f"{doc_id}.json"
    if not job_path.exists():
        raise HTTPException(status_code=404, detail="Job not found")
        
    try:
        data = json.loads(job_path.read_text())
        return data
    except Exception as e:
        raise HTTPException(status_code=500, detail="Error reading job state")


@app.get("/health")
async def health_check():
    """Health check endpoint."""
    return {"status": "ok"}
