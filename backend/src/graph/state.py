"""LangGraph state definition for redaction workflow."""
from typing import TypedDict, Annotated, Sequence, Optional
import operator
from langchain_core.messages import BaseMessage


class RedactionEntry(TypedDict):
    """Single redaction entry in the manifest."""
    original: str
    redacted: str
    category: str
    reasoning: str


class PHICandidate(TypedDict):
    """PHI candidate finding by the descrambler."""
    value: str
    confidence: float


class RedactionState(TypedDict):
    """
    The state structure passed between agents in the LangGraph workflow,
    matching the broadInfraArchPlan.md schema.
    """
    original_text: str
    redacted_text: Optional[str]
    redaction_manifest: list[RedactionEntry]
    descrambler_findings: list[PHICandidate]

    ground_truth_phi: Optional[list[dict]]

    privacy_score: Optional[float]
    utility_score: Optional[float]
    combined_score: Optional[float]
    
    best_q_score: Optional[float]
    best_redacted_text: Optional[str]
    best_redaction_manifest: Optional[list[RedactionEntry]]
    
    iteration: int
    max_iterations: int
    framework: str
    
    scrambler_prompt: str
    descrambler_prompt: str
    supervisor_feedback: Optional[str]
    converged: bool

    scrambler_memories: Optional[list[str]]
    descrambler_memories: Optional[list[str]]
    prompt_history: Optional[list[dict]]

    # Profiling: when True, nodes record timings into profile_timings
    profile: Optional[bool]
    profile_timings: Optional[list[dict]]

    messages: Annotated[Sequence[BaseMessage], operator.add]
