"""
Supervisor agent node.

Scores both agents, stores experiences in Mem0, retrieves relevant
memories, and uses the DSPy GEPA reflective optimizer to produce
improved system prompts for the next iteration.
"""

from __future__ import annotations

import time
from langchain_google_genai import ChatGoogleGenerativeAI

from backend.src.graph.state import RedactionState
from backend.src.memory.agent_memory import get_memory_store
from backend.src.optimization.prompt_optimizer import optimize_prompt
from backend.src.prompts.history import get_history_summary, save_prompt_version
from backend.src.prompts.store import get_prompt, save_prompt
from backend.src.scoring.combined import calculate_q_score


def _format_findings_summary(state: dict) -> str:
    """Build a concise human-readable summary of descrambler findings."""
    findings = state.get("descrambler_findings", [])
    if not findings:
        return "The descrambler found no PHI in the redacted text."

    high = [f for f in findings if f.get("confidence", 0) >= 0.7]
    mid = [f for f in findings if 0.3 <= f.get("confidence", 0) < 0.7]
    low = [f for f in findings if f.get("confidence", 0) < 0.3]

    parts = [f"Total findings: {len(findings)}."]
    if high:
        vals = ", ".join(f'"{f["value"]}"' for f in high[:5])
        parts.append(f"High-confidence ({len(high)}): {vals}")
    if mid:
        parts.append(f"Medium-confidence ({len(mid)})")
    if low:
        parts.append(f"Low-confidence ({len(low)})")
    return " | ".join(parts)


def _format_experience(
    agent_name: str,
    iteration: int,
    p_score: float,
    u_score: float,
    q_score: float,
    converged: bool,
    findings_summary: str,
    feedback_text: str,
) -> str:
    """Compose the experience text to store in Mem0 for the supervisor node."""
    return (
        f"Iteration {iteration}: Q={q_score:.3f} (P={p_score:.3f}, U={u_score:.3f}). "
        f"Converged={converged}. {findings_summary}"
        + (f" Supervisor feedback: {feedback_text[:500]}" if feedback_text else "")
    )


def _format_supervisor_experience(
    iteration: int,
    p_score: float,
    u_score: float,
    q_score: float,
    converged: bool,
    findings_summary: str,
    feedback_text: str,
) -> str:
    """Compose the experience text to store in Mem0 for the supervisor node."""
    return (
        f"Iteration {iteration}: Q={q_score:.3f} (P={p_score:.3f}, U={u_score:.3f}). "
        f"Converged={converged}. {findings_summary}"
        + (f" Supervisor feedback: {feedback_text[:500]}" if feedback_text else "")
    )


def supervisor_node(state: RedactionState) -> dict:
    """Supervisor node: score, memorise, reflect, and optimise prompts."""
    profile = state.get("profile") is True
    profile_timings = list(state.get("profile_timings") or [])

    # ---- 1. Scoring ----
    t0 = time.perf_counter()
    p_score, u_score, q_score = calculate_q_score(state, alpha=0.7)
    if profile:
        profile_timings.append({"step": "supervisor.scoring", "duration_sec": time.perf_counter() - t0})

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

    findings_summary = _format_findings_summary(state)
    scrambler_memories: list[str] = []
    descrambler_memories: list[str] = []
    
    # Placeholders for optimizer lists if missing
    scrambler_memories_list = scrambler_memories
    descrambler_memories_list = descrambler_memories

    # ---- 2. Store experiences & retrieve memories ----
    t_mem_start = time.perf_counter()
    try:
        mem = get_memory_store()

        scrambler_exp = _format_experience("scrambler", iteration, p_score, u_score, q_score, converged, findings_summary, "")
        descrambler_exp = _format_experience("descrambler", iteration, p_score, u_score, q_score, converged, findings_summary, "")

        mem.store_experience("scrambler", iteration, scrambler_exp, {"q_score": q_score})
        mem.store_experience("descrambler", iteration, descrambler_exp, {"q_score": q_score})

        # Improve
        scrambler_memories = mem.retrieve_relevant_memories(
            "scrambler", "improve privacy score reduce PHI leakage while preserving utility"
        )
        descrambler_memories = mem.retrieve_relevant_memories(
            "descrambler", "improve adversarial PHI reconstruction rate"
        )
    except Exception as e:
        print(f"[Supervisor] Memory store error (non-fatal): {e}")
    if profile:
        profile_timings.append({"step": "supervisor.memory", "duration_sec": time.perf_counter() - t_mem_start})

    # ---- 3. GEPA prompt optimisation (only when not converged) ----
    if not converged:
        llm = ChatGoogleGenerativeAI(model="gemini-2.0-flash", temperature=0.1)
        # Placeholder for SupervisorFeedback if missing (it seems to be missing in imports anyway)
        class SupervisorFeedback(BaseModel):
            patches: str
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
            if profile:
                t0 = time.perf_counter()
            new_scrambler, reflection_s = optimize_prompt(
                agent_name="scrambler",
                current_prompt=next_scrambler_prompt,
                privacy_score=p_score,
                utility_score=u_score,
                q_score=q_score,
                findings_summary=findings_summary,
                memories="\n---\n".join(scrambler_memories_list),
                history_summary=""
            )
            if profile:
                profile_timings.append({"step": "supervisor.gepa_scrambler", "duration_sec": time.perf_counter() - t0})
            next_scrambler_prompt = new_scrambler
            save_prompt_version("scrambler", new_scrambler, iteration, q_score, reflection_s)
            save_prompt("scrambler", new_scrambler, version="latest")
        except Exception as e:
            print(f"[Supervisor] Scrambler optimisation failed: {e}")
            reflection_s = f"Error: {e}"

        try:
            if profile:
                t0 = time.perf_counter()
            new_descrambler, reflection_d = optimize_prompt(
                agent_name="descrambler",
                current_prompt=next_descrambler_prompt,
                privacy_score=p_score,
                utility_score=u_score,
                q_score=q_score,
                findings_summary=findings_summary,
                memories="\n---\n".join(descrambler_memories_list),
                history_summary=""
            )
            if profile:
                profile_timings.append({"step": "supervisor.gepa_descrambler", "duration_sec": time.perf_counter() - t0})
            next_descrambler_prompt = new_descrambler
            save_prompt_version("descrambler", new_descrambler, iteration, q_score, reflection_d)
            save_prompt("descrambler", new_descrambler, version="latest")
        except Exception as e:
            print(f"Supervisor Node Error: {e}")
            converged = True

    # ---- 4. Store supervisor experience in Mem0 (same as scrambler/descrambler) ----
    try:
        mem = get_memory_store()
        supervisor_exp = _format_supervisor_experience(
            iteration, p_score, u_score, q_score, converged, findings_summary, feedback_text
        )
        mem.store_experience("supervisor", iteration, supervisor_exp, {"q_score": q_score})
    except Exception as e:
        print(f"[Supervisor] Memory store error (supervisor experience, non-fatal): {e}")

    # ---- 4. Store supervisor experience in Mem0 (same as scrambler/descrambler) ----
    try:
        mem = get_memory_store()
        supervisor_exp = _format_supervisor_experience(
            iteration, p_score, u_score, q_score, converged, findings_summary, feedback_text
        )
        mem.store_experience("supervisor", iteration, supervisor_exp, {"q_score": q_score})
    except Exception as e:
        print(f"[Supervisor] Memory store error (supervisor experience, non-fatal): {e}")

    out = {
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
    if profile:
        out["profile_timings"] = profile_timings
    return out
