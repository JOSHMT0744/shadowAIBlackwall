from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from typing import Optional, List, Any

from src.graph.flow import create_arl_workflow
from src.memory.agent_memory import get_memory_store
from src.prompts.store import get_prompt

app = FastAPI(
    title="shadowAIBlackwall Redaction API",
    description="API for the LangGraph-based Adversarial Redaction Engine",
    version="1.0.0"
)

# Eagerly initialise the Mem0 memory store so it is ready for the first request
get_memory_store()

# Initialize the workflow
workflow = create_arl_workflow()

class RedactRequest(BaseModel):
    text: str = Field(..., description="The original text to redact")
    max_iterations: Optional[int] = Field(3, description="Maximum number of scrambler-descrambler-supervisor iterations")
    framework: Optional[str] = Field("HIPAA", description="The compliance framework to use: HIPAA or GDPR")
    
class RedactionEntryModel(BaseModel):
    original: str
    redacted: str
    category: str
    reasoning: str
    
class PHICandidateModel(BaseModel):
    value: str
    confidence: float

class RedactResponse(BaseModel):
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
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/health")
async def health_check():
    return {"status": "ok"}
