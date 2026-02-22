"""
Supervisor agent node.

Scores both agents, stores experiences in Mem0, retrieves relevant
memories, and uses the DSPy GEPA reflective optimizer to produce
improved system prompts for the next iteration.
"""

from __future__ import annotations

from pprint import pformat
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.prompts import ChatPromptTemplate
from pydantic import BaseModel, Field
import time
from backend.src.graph.state import RedactionState
from backend.src.prompts.store import get_prompt, save_prompt
from backend.src.scoring.combined import calculate_q_score
from backend.src.memory.agent_memory import get_memory_store
from backend.src.optimization.prompt_optimizer import optimize_prompt

class SupervisorFeedback(BaseModel):
    analysis: str = Field(description="Diagnosis of scoring performance. Priority: P1 leaks > P2 reconstruction > U over-redaction.")
    scrambler_patch: str = Field(description="Directives for the scrambler to fix leaks or recover utility.", default="")
    descrambler_patch: str = Field(description="Directives for the descrambler to improve reconstruction.", default="")

def supervisor_node(state: RedactionState) -> dict:
    """
    The Supervisor Agent node:
    Scores both agents and controls the self-modification loop.
    Implements 'Security First' logic: P1 leak = instant failure.
    Utility requirements tighten exponentially over iterations.
    """
    # 1. Calculate scores
    p_score, u_score, q_score = calculate_q_score(state, alpha=0.7)
    
    current_best_q = state.get("best_q_score") or 0.0
    is_new_best = q_score > current_best_q

    best_q_score = q_score if is_new_best else current_best_q
    best_redacted_text = (
        state.get("redacted_text") if is_new_best else state.get("best_redacted_text")
    )
    best_manifest = (
        state.get("redaction_manifest") if is_new_best else state.get("best_redaction_manifest")
    )

    iteration = state.get("iteration", 0) + 1
    max_iter = state.get("max_iterations", 3)
    
    # Convergence threshold
    converged = q_score >= 0.85 or iteration >= max_iter

    feedback_text = ""
    next_scrambler_prompt = state.get("scrambler_prompt") or get_prompt("scrambler")
    next_descrambler_prompt = state.get("descrambler_prompt") or get_prompt("descrambler")
    
    scrambler_memories = state.get("scrambler_memories", []) or []
    descrambler_memories = state.get("descrambler_memories", []) or []
    
    if not converged:
        llm = ChatGoogleGenerativeAI(model="gemini-2.5-pro", temperature=0.1)
        structured_llm = llm.with_structured_output(SupervisorFeedback)
        
        # System prompt with ARL rules
        prompt_str = f"""
You are the Supervisor oversees a high-stakes ARL redaction loop.
Current Strategy: SECURITY DOMINANCE.

SCORING RULES:
1. P1 (Privacy Leak): If ANY ground-truth PHI remains in the text, Privacy=0 and Q-Score=0. THIS IS A CRITICAL FAILURE.
2. U2 (Over-Redaction): We allow heavy scrubbing in early rounds, but if the Descrambler fails (P2 is high), we TIGHTEN the requirement for original text recovery.

PRIORITIES:
1. Fix all P1 Leaks (Missing information).
2. Harden P2 (Adversary success).
3. If P=1.0, recover U (Utility) by reducing over-scrubbing.
"""
        
        prompt = ChatPromptTemplate.from_messages([
            ("system", prompt_str),
            ("user", "Iteration: {iteration}/{max_iter}\nPrivacy Score: {p_score}\nUtility Score: {u_score}\nCombined Q Score: {q_score}\n\nManifest:\n{manifest}\n\nFindings:\n{findings}\n\nPatches?")
        ])
        
        try:
            result = (prompt | structured_llm).invoke({
                "iteration": iteration,
                "max_iter": max_iter,
                "p_score": round(p_score, 3),
                "u_score": round(u_score, 3),
                "q_score": round(q_score, 3),
                "manifest": pformat(state.get("redaction_manifest", [])),
                "findings": pformat(state.get("descrambler_findings", []))
            })
            
            feedback_text = result.analysis
            
            # 1. Store patch suggestions in Mem0
            memory_store = get_memory_store()
            if result.scrambler_patch:
                exp = f"Analysis: {result.analysis}\nPatch: {result.scrambler_patch}"
                memory_store.store_experience("scrambler", iteration, exp, {"p": p_score, "u": u_score})
            if result.descrambler_patch:
                exp = f"Analysis: {result.analysis}\nPatch: {result.descrambler_patch}"
                memory_store.store_experience("descrambler", iteration, exp, {"p": p_score, "u": u_score})
                
            # 2. Retrieve relevant memories
            scrambler_memories_list = memory_store.retrieve_relevant_memories("scrambler", str(state.get("redaction_manifest", [])))
            descrambler_memories_list = memory_store.retrieve_relevant_memories("descrambler", str(state.get("descrambler_findings", [])))
            
            scrambler_memories = scrambler_memories_list
            descrambler_memories = descrambler_memories_list
            
            # 3. DSPy GEPA Prompt Optimization
            findings_summary = pformat(state.get("descrambler_findings", []))
            
            print("[Supervisor] Optimizing Scrambler Prompt via DSPy...")
            next_scrambler_prompt, s_refl = optimize_prompt(
                agent_name="scrambler",
                current_prompt=next_scrambler_prompt,
                privacy_score=p_score,
                utility_score=u_score,
                q_score=q_score,
                findings_summary=findings_summary,
                memories="\n---\n".join(scrambler_memories_list),
                history_summary=""
            )
            save_prompt("scrambler", next_scrambler_prompt, version="latest")
            
            print("[Supervisor] Optimizing Descrambler Prompt via DSPy...")
            next_descrambler_prompt, d_refl = optimize_prompt(
                agent_name="descrambler",
                current_prompt=next_descrambler_prompt,
                privacy_score=p_score,
                utility_score=u_score,
                q_score=q_score,
                findings_summary=findings_summary,
                memories="\n---\n".join(descrambler_memories_list),
                history_summary=""
            )
            save_prompt("descrambler", next_descrambler_prompt, version="latest")
            
            feedback_text += f"\n\n[Scrambler Reflection]: {s_refl}\n[Descrambler Reflection]: {d_refl}"
                
        except Exception as e:
            print(f"Supervisor Node Error: {e}")
            converged = True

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
        "scrambler_memories": scrambler_memories,
        "descrambler_memories": descrambler_memories,
        "iteration": iteration,
    }
