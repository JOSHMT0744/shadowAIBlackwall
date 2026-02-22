"""
Supervisor agent node.

Scores both agents, stores experiences in Mem0, retrieves relevant
memories, and uses the DSPy GEPA reflective optimizer to produce
improved system prompts for the next iteration.
"""

from __future__ import annotations

import time

from langchain_google_genai import ChatGoogleGenerativeAI

from src.graph.state import RedactionState
from src.logger import (
    get_logger,
    log_findings_summary,
    log_manifest_summary,
    log_memory_retrieve,
    log_memory_store,
    log_node_enter,
    log_node_exit,
    log_optimizer_step,
    log_score_delta,
    log_timing,
)
from src.memory.agent_memory import get_memory_store
from src.optimization.prompt_optimizer import optimize_prompt
from src.prompts.history import get_history_summary, save_prompt_version
from src.prompts.store import get_prompt, save_prompt
from src.scoring.combined import calculate_q_score

log = get_logger(__name__)


def _format_findings_summary(state: dict) -> str:
    """Build a concise human-readable summary of descrambler findings."""
    findings = state.get("scraper_findings", [])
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
    state: dict,
) -> str:
    """Compose the experience text to store in Mem0 for redactor or scraper."""
    manifest = state.get("redaction_manifest", [])
    manifest_count = len(manifest)

    if agent_name == "redactor":
        return (
            f"Iteration {iteration}: Q={q_score:.3f} (P={p_score:.3f}, U={u_score:.3f}). "
            f"Redactor produced {manifest_count} redaction entries."
        )
    else:
        findings_summary = _format_findings_summary(state)
        return (
            f"Iteration {iteration}: Q={q_score:.3f} (P={p_score:.3f}, U={u_score:.3f}). "
            f"Scraper attempted to recover PHI from redacted text. {findings_summary}"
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

    iteration_display = state.get("iteration", 0)
    log_node_enter(log, "supervisor", iteration_display)
    t_node_start = time.perf_counter()

    log.info(
        "🧑‍⚖️  SUPERVISOR START  iter=%d  max_iter=%d  framework=%s",
        iteration_display,
        state.get("max_iterations", 3),
        state.get("framework", "HIPAA"),
    )

    # Log incoming state summary
    log_manifest_summary(
        log, state.get("redaction_manifest", []), label="Incoming Manifest"
    )
    log_findings_summary(
        log, state.get("scraper_findings", []), label="Incoming Findings"
    )

    if state.get("best_q_score") is not None:
        log.debug(
            "📈 PREV BEST  Q=%.4f  (tracking best across iterations)",
            state.get("best_q_score"),
        )

    # ── 1. Scoring ──────────────────────────────────────────────────────────
    log.info("📊 SCORING  computing P, U, Q scores…")
    t0 = time.perf_counter()
    print(f"  [TRACKING] -> Supervisor: Calculating Privacy, Utility, and overall Q scores...")
    p_score, u_score, q_score = calculate_q_score(state, alpha=0.7)
    scoring_elapsed = time.perf_counter() - t0

    if profile:
        profile_timings.append(
            {"step": "supervisor.scoring", "duration_sec": scoring_elapsed}
        )

    log.info(
        "📊 SCORES  P=%.4f  U=%.4f  Q=%.4f  elapsed=%.3fs",
        p_score,
        u_score,
        q_score,
        scoring_elapsed,
    )

    # Score delta vs previous best
    prev_best_q: float | None = state.get("best_q_score")
    log_score_delta(log, iteration_display, prev_best_q, q_score, p_score, u_score)

    # Privacy sub-score diagnostics
    if p_score == 0.0:
        log.warning(
            "🔴 PRIVACY BREACH  P=0.0 — PHI leaked directly into redacted text!"
        )
    elif p_score < 0.5:
        log.warning(
            "🟡 LOW PRIVACY  P=%.4f — high adversarial reconstruction rate", p_score
        )
    else:
        log.info("🟢 PRIVACY OK  P=%.4f", p_score)

    if u_score < 0.4:
        log.warning(
            "🟡 LOW UTILITY  U=%.4f — over-redaction may be degrading text coherence",
            u_score,
        )

    # ── 2. Best-so-far tracking ──────────────────────────────────────────────
    current_best_q = prev_best_q or 0.0
    is_new_best = q_score > current_best_q

    if is_new_best:
        log.info(
            "🏆 NEW BEST Q  %.4f  (was %.4f)  +%.4f improvement",
            q_score,
            current_best_q,
            q_score - current_best_q,
        )
    else:
        log.debug(
            "📉 NO IMPROVEMENT  current=%.4f  best=%.4f",
            q_score,
            current_best_q,
        )

    best_q_score = q_score if is_new_best else current_best_q
    best_redacted_text = (
        state.get("redacted_text") if is_new_best else state.get("best_redacted_text")
    )
    best_manifest = (
        state.get("redaction_manifest")
        if is_new_best
        else state.get("best_redaction_manifest")
    )

    iteration = state.get("iteration", 0) + 1
    max_iter = state.get("max_iterations", 3)

    converged = q_score >= 0.95 or iteration >= max_iter

    log.info(
        "🔀 CONVERGENCE CHECK  iter=%d/%d  Q=%.4f  converged=%s  reason=%s",
        iteration,
        max_iter,
        q_score,
        converged,
        "Q>=0.95"
        if q_score >= 0.95
        else ("max_iter" if iteration >= max_iter else "continue"),
    )
    
    print(f"  [TRACKING] -> Supervisor: Scores - P={p_score:.3f}, U={u_score:.3f}, Q={q_score:.3f}")
    if converged:
        print(f"  [TRACKING] -> Supervisor: Target reached or Max Iterations hit. Terminating workflow.")

    feedback_text = ""
    next_redactor_prompt = state.get("redactor_prompt") or get_prompt("scrambler")
    next_scraper_prompt = state.get("scraper_prompt") or get_prompt("descrambler")

    findings_summary = _format_findings_summary(state)
    redactor_memories: list[str] = []
    scraper_memories: list[str] = []

    # ── 3. Memory: store experiences & retrieve relevant memories ────────────
    log.info("🧠 MEMORY  storing iteration experiences…")
    t_mem_start = time.perf_counter()
    try:
        mem = get_memory_store()

        redactor_exp = _format_experience(
            "redactor", iteration, p_score, u_score, q_score, state
        )
        scraper_exp = _format_experience(
            "scraper", iteration, p_score, u_score, q_score, state
        )

        log_memory_store(log, "redactor", iteration, redactor_exp)
        mem.store_experience("redactor", iteration, redactor_exp, {"q_score": q_score})

        log_memory_store(log, "scraper", iteration, scraper_exp)
        mem.store_experience("scraper", iteration, scraper_exp, {"q_score": q_score})

        log.debug("🧠 MEMORY  retrieving relevant memories for redactor…")
        redactor_query = (
            "improve privacy score reduce PHI leakage while preserving utility"
        )
        redactor_memories = mem.retrieve_relevant_memories("redactor", redactor_query)
        log_memory_retrieve(log, "redactor", redactor_query, len(redactor_memories))

        if redactor_memories:
            log.debug("🧠 REDACTOR MEMORIES  (%d retrieved):", len(redactor_memories))
            for i, m in enumerate(redactor_memories[:5]):
                log.debug("   [%02d] %s", i + 1, m[:120])

        log.debug("🧠 MEMORY  retrieving relevant memories for scraper…")
        scraper_query = "improve adversarial PHI reconstruction rate"
        scraper_memories = mem.retrieve_relevant_memories("scraper", scraper_query)
        log_memory_retrieve(log, "scraper", scraper_query, len(scraper_memories))

        if scraper_memories:
            log.debug("🧠 SCRAPER MEMORIES  (%d retrieved):", len(scraper_memories))
            for i, m in enumerate(scraper_memories[:5]):
                log.debug("   [%02d] %s", i + 1, m[:120])

    except Exception as e:
        log.error(
            "✖  MEMORY  store/retrieve error (non-fatal): %s",
            e,
            exc_info=True,
        )

    mem_elapsed = time.perf_counter() - t_mem_start
    log.info("🧠 MEMORY  ops complete  elapsed=%.3fs", mem_elapsed)

    if profile:
        profile_timings.append(
            {"step": "supervisor.memory", "duration_sec": mem_elapsed}
        )

    # ── 4. GEPA prompt optimisation (only when not converged) ────────────────
    if not converged:
        log.info("⚙️  GEPA OPTIMIZER  starting prompt optimisation (not yet converged)…")
        print(f"  [TRACKING] -> Supervisor: Adjusting prompt strategies via GEPA Optimizer...")

        _max_mem_chars = 120
        _cap = lambda ms: "\n".join(
            (
                m[:_max_mem_chars] + ("..." if len(m) > _max_mem_chars else "")
                for m in ms[:5]
            )
        )
        memories_text_s = (
            _cap(redactor_memories) if redactor_memories else "No memories yet."
        )
        memories_text_d = (
            _cap(scraper_memories) if scraper_memories else "No memories yet."
        )

        history_s = get_history_summary("scrambler")
        history_d = get_history_summary("descrambler")

        log.debug(
            "⚙️  GEPA  history_scrambler_len=%d  history_descrambler_len=%d",
            len(history_s),
            len(history_d),
        )

        # ── Redactor prompt optimisation ──────────────────────────────────────
        try:
            log_optimizer_step(
                log,
                "scrambler",
                "start",
                f"current_prompt_len={len(next_redactor_prompt)}",
            )
            if profile:
                t0 = time.perf_counter()

            new_redactor, reflection_s = optimize_prompt(
                agent_name="redactor",
                current_prompt=next_redactor_prompt,
                privacy_score=p_score,
                utility_score=u_score,
                q_score=q_score,
                findings_summary=findings_summary,
                memories=memories_text_s,
                history_summary=history_s,
            )

            if profile:
                gepa_s_elapsed = time.perf_counter() - t0
                profile_timings.append(
                    {"step": "supervisor.gepa_redactor", "duration_sec": gepa_s_elapsed}
                )
                log.debug("⚙️  GEPA SCRAMBLER  elapsed=%.3fs", gepa_s_elapsed)

            prompt_changed = new_redactor != next_redactor_prompt
            next_redactor_prompt = new_redactor
            save_prompt_version(
                "redactor", new_redactor, iteration, q_score, reflection_s
            )
            save_prompt("scrambler", new_redactor, version="latest")

            log_optimizer_step(
                log,
                "scrambler",
                "done",
                f"changed={prompt_changed}  new_len={len(new_redactor)}",
            )
            log.debug(
                "⚙️  GEPA SCRAMBLER REFLECTION:  %s",
                reflection_s[:300] if reflection_s else "(empty)",
            )
            log.debug(
                "⚙️  GEPA SCRAMBLER NEW PROMPT (preview):  %s",
                new_redactor[:200] if new_redactor else "(empty)",
            )

        except Exception as e:
            log.error(
                "✖  GEPA  Redactor optimisation failed: %s",
                e,
                exc_info=True,
            )
            reflection_s = f"Error: {e}"

        # ── Scraper prompt optimisation ───────────────────────────────────────
        try:
            log_optimizer_step(
                log,
                "scraper",
                "start",
                f"current_prompt_len={len(next_scraper_prompt)}",
            )
            if profile:
                t0 = time.perf_counter()

            new_scraper, reflection_d = optimize_prompt(
                agent_name="scraper",
                current_prompt=next_scraper_prompt,
                privacy_score=p_score,
                utility_score=u_score,
                q_score=q_score,
                findings_summary=findings_summary,
                memories=memories_text_d,
                history_summary=history_d,
            )

            if profile:
                gepa_d_elapsed = time.perf_counter() - t0
                profile_timings.append(
                    {"step": "supervisor.gepa_scraper", "duration_sec": gepa_d_elapsed}
                )
                log.debug("⚙️  GEPA SCRAPER  elapsed=%.3fs", gepa_d_elapsed)

            prompt_changed = new_scraper != next_scraper_prompt
            next_scraper_prompt = new_scraper
            save_prompt_version(
                "scraper", new_scraper, iteration, q_score, reflection_d
            )
            save_prompt("descrambler", new_scraper, version="latest")

            log_optimizer_step(
                log,
                "scraper",
                "done",
                f"changed={prompt_changed}  new_len={len(new_scraper)}",
            )
            log.debug(
                "⚙️  GEPA SCRAPER REFLECTION:  %s",
                reflection_d[:300] if reflection_d else "(empty)",
            )
            log.debug(
                "⚙️  GEPA SCRAPER NEW PROMPT (preview):  %s",
                new_scraper[:200] if new_scraper else "(empty)",
            )

        except Exception as e:
            log.error(
                "✖  GEPA  Scraper optimisation failed: %s",
                e,
                exc_info=True,
            )
            reflection_d = f"Error: {e}"

        feedback_text = (
            f"Redactor reflection: {reflection_s}\nScraper reflection: {reflection_d}"
        )
        log.info("⚙️  GEPA  optimisation complete for both agents")

    else:
        feedback_text = "Converged."
        log.info(
            "✅ CONVERGED  iter=%d  Q=%.4f  skipping prompt optimisation",
            iteration,
            q_score,
        )

    # ── 5. Store supervisor experience in Mem0 ────────────────────────────────
    log.debug("🧠 MEMORY  storing supervisor experience…")
    try:
        mem = get_memory_store()
        supervisor_exp = _format_supervisor_experience(
            iteration,
            p_score,
            u_score,
            q_score,
            converged,
            findings_summary,
            feedback_text,
        )
        log_memory_store(log, "supervisor", iteration, supervisor_exp)
        mem.store_experience(
            "supervisor", iteration, supervisor_exp, {"q_score": q_score}
        )
        log.debug("🧠 MEMORY  supervisor experience stored OK")
    except Exception as e:
        log.error(
            "✖  MEMORY  supervisor experience store error (non-fatal): %s",
            e,
            exc_info=True,
        )

    # ── 6. Build output state ─────────────────────────────────────────────────
    out = {
        "privacy_score": p_score,
        "utility_score": u_score,
        "combined_score": q_score,
        "best_q_score": best_q_score,
        "best_redacted_text": best_redacted_text,
        "best_redaction_manifest": best_manifest,
        "converged": converged,
        "supervisor_feedback": feedback_text,
        "redactor_prompt": next_redactor_prompt,
        "scraper_prompt": next_scraper_prompt,
        "redactor_memories": redactor_memories,
        "scraper_memories": scraper_memories,
        "iteration": iteration,
    }
    if profile:
        out["profile_timings"] = profile_timings

    elapsed_node = time.perf_counter() - t_node_start
    log_node_exit(
        log,
        "supervisor",
        iteration,
        elapsed_node,
        extra_summary=(
            f"Q={q_score:.4f}  best_Q={best_q_score:.4f}  converged={converged}"
        ),
    )

    if converged:
        log.info(
            "🏁 WORKFLOW COMPLETE  final_Q=%.4f  final_P=%.4f  final_U=%.4f  "
            "total_iters=%d  best_Q=%.4f",
            q_score,
            p_score,
            u_score,
            iteration,
            best_q_score,
        )

    return out
