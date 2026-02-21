from pprint import pformat
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.prompts import ChatPromptTemplate
from pydantic import BaseModel, Field
import time
from backend.src.graph.state import RedactionState
from backend.src.prompts.store import get_prompt, save_prompt
from backend.src.scoring.combined import calculate_q_score

class SupervisorFeedback(BaseModel):
    analysis: str = Field(description="Brief analysis diagnosing why the descrambler found PHI or why utility was lost.")
    scrambler_patch: str = Field(description="A specific instruction patch to append to the scrambler's prompt.", default="")
    descrambler_patch: str = Field(description="A specific instruction patch to append to the descrambler's prompt.", default="")

def supervisor_node(state: RedactionState) -> dict:
    """
    The Supervisor Agent node:
    Scores both agents and controls the self-modification loop via RL-lite patching.
    """
    # 1. Scoring using real metrics logic
    p_score, u_score, q_score = calculate_q_score(state, alpha=0.7)
    
    # 1b. Track the best score
    current_best_q = state.get("best_q_score") or 0.0
    is_new_best = q_score > current_best_q
    
    best_q_score = q_score if is_new_best else current_best_q
    best_redacted_text = state.get("redacted_text") if is_new_best else state.get("best_redacted_text")
    best_manifest = state.get("redaction_manifest") if is_new_best else state.get("best_redaction_manifest")
    
    iteration = state.get("iteration", 0) + 1
    max_iter = state.get("max_iterations", 3)
    
    converged = q_score >= 0.85 or iteration >= max_iter
    
    feedback_text = ""
    next_scrambler_prompt = state.get("scrambler_prompt") or get_prompt("scrambler")
    next_descrambler_prompt = state.get("descrambler_prompt") or get_prompt("descrambler")
    
    # 2. If not converged, LLM generates a patch
    if not converged:
        llm = ChatGoogleGenerativeAI(model="gemini-3.1-pro", temperature=0.2)
        structured_llm = llm.with_structured_output(SupervisorFeedback)
        
        prompt_str = get_prompt("supervisor")
        prompt = ChatPromptTemplate.from_messages([
            ("system", prompt_str),
            ("user", "Iteration: {iteration}\nPrivacy Score: {p_score}\nUtility Score: {u_score}\nCombined Q Score: {q_score}\n\nScrambler Manifest:\n{manifest}\n\nDescrambler Findings:\n{findings}\n\nProvide patches to improve both agents.")
        ])
        
        try:
            result = (prompt | structured_llm).invoke({
                "iteration": iteration,
                "p_score": round(p_score, 3),
                "u_score": round(u_score, 3),
                "q_score": round(q_score, 3),
                "manifest": pformat(state.get("redaction_manifest", [])),
                "findings": pformat(state.get("descrambler_findings", []))
            })
            
            feedback_text = result.analysis
            timestamp_version = str(int(time.time()))
            
            if result.scrambler_patch:
                next_scrambler_prompt += f"\n\n[Supervisory Patch Iteration {iteration}]:\n{result.scrambler_patch}"
                save_prompt("scrambler", next_scrambler_prompt, version=timestamp_version)
                save_prompt("scrambler", next_scrambler_prompt, version="latest")
                
            if result.descrambler_patch:
                next_descrambler_prompt += f"\n\n[Supervisory Patch Iteration {iteration}]:\n{result.descrambler_patch}"
                save_prompt("descrambler", next_descrambler_prompt, version=timestamp_version)
                save_prompt("descrambler", next_descrambler_prompt, version="latest")
                
        except Exception as e:
            print(f"Error in Supervisor loop: {e}")
            converged = True # Failsafe

    return {
        "privacy_score": p_score,
        "utility_score": u_score,
        "combined_score": q_score,
        "best_q_score": best_q_score,
        "best_redacted_text": best_redacted_text,
        "best_redaction_manifest": best_manifest,
        "converged": converged,
        "supervisor_feedback": feedback_text,
        "scrambler_prompt": next_scrambler_prompt,
        "descrambler_prompt": next_descrambler_prompt,
        "iteration": iteration
    }
