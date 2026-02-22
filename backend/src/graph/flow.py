"""
LangGraph workflow for the Adversarial Reinforcement Learning obfuscator.
Connects Scrambler → Descrambler → Supervisor in an iterative loop.
"""

from __future__ import annotations

import time

from langgraph.graph import END, StateGraph

from src.agents.descrambler import scraper_node
from src.agents.scrambler import redactor_node
from src.agents.supervisor import supervisor_node
from src.graph.state import RedactionState
from src.logger import get_logger, log_node_enter, log_node_exit

log = get_logger(__name__)


# ---------------------------------------------------------------------------
# Instrumented node wrappers
# ---------------------------------------------------------------------------


def _timed_node(name: str, fn):
    """Wrap a node function with entry/exit logging and elapsed timing."""

    def wrapper(state: RedactionState) -> dict:
        iteration = state.get("iteration", 0)
        log_node_enter(log, name, iteration)
        t0 = time.perf_counter()

        try:
            result = fn(state)
        except Exception as exc:
            elapsed = time.perf_counter() - t0
            log.error(
                "✖  NODE CRASH  %-12s  iter=%d  elapsed=%.3fs  error=%s",
                name.upper(),
                iteration,
                elapsed,
                exc,
                exc_info=True,
            )
            raise

        elapsed = time.perf_counter() - t0
        # Build a short summary of what the node produced
        summary_parts = []
        if "redacted_text" in result:
            summary_parts.append(
                f"redacted_len={len(result.get('redacted_text') or '')}"
            )
        if "redaction_manifest" in result:
            summary_parts.append(
                f"manifest={len(result.get('redaction_manifest', []))}"
            )
        if "scraper_findings" in result:
            summary_parts.append(f"findings={len(result.get('scraper_findings', []))}")
        if "combined_score" in result or "best_q_score" in result:
            q = result.get("best_q_score") or result.get("combined_score")
            if q is not None:
                summary_parts.append(f"Q={q:.4f}")
        if "converged" in result:
            summary_parts.append(f"converged={result['converged']}")

        log_node_exit(
            log,
            name,
            iteration,
            elapsed,
            extra_summary="  ".join(summary_parts),
        )
        return result

    wrapper.__name__ = fn.__name__
    wrapper.__doc__ = fn.__doc__
    return wrapper


# ---------------------------------------------------------------------------
# Routing logic
# ---------------------------------------------------------------------------


def _should_continue(state: RedactionState) -> str:
    """Decide whether to loop back to the redactor or terminate."""
    converged = state.get("converged", False)
    iteration = state.get("iteration", 0)
    max_iter = state.get("max_iterations", 3)
    q_score = state.get("best_q_score") or state.get("combined_score") or 0.0

    if converged:
        reason = "Q>=0.95" if q_score >= 0.95 else f"max_iter={max_iter}"
        log.info(
            "🏁 ROUTING  → END  reason=%s  iter=%d  Q=%.4f",
            reason,
            iteration,
            q_score,
        )
        return END

    log.info(
        "🔄 ROUTING  → redactor  iter=%d  Q=%.4f  (continuing loop)",
        iteration,
        q_score,
    )
    return "redactor"


# ---------------------------------------------------------------------------
# Workflow factory
# ---------------------------------------------------------------------------


def create_arl_workflow() -> StateGraph:
    """
    Build and compile the LangGraph ARL workflow.

    Graph topology:
        redactor → scraper → supervisor ──(converged?)──► END
                       ▲                  └──(continue)──► redactor
    """
    log.info("🔧 WORKFLOW  building ARL StateGraph…")
    t0 = time.perf_counter()

    workflow = StateGraph(RedactionState)

    # ── Nodes (wrapped for logging) ──────────────────────────────────────────
    workflow.add_node("redactor", _timed_node("redactor", redactor_node))
    workflow.add_node("scraper", _timed_node("scraper", scraper_node))
    workflow.add_node("supervisor", _timed_node("supervisor", supervisor_node))

    log.debug("🔧 WORKFLOW  nodes registered: redactor, scraper, supervisor")

    # ── Edges ────────────────────────────────────────────────────────────────
    workflow.set_entry_point("redactor")
    workflow.add_edge("redactor", "scraper")
    workflow.add_edge("scraper", "supervisor")
    workflow.add_conditional_edges("supervisor", _should_continue)

    log.debug(
        "🔧 WORKFLOW  edges: redactor→scraper  scraper→supervisor  "
        "supervisor→{END | redactor}"
    )

    # ── Compile ──────────────────────────────────────────────────────────────
    compiled = workflow.compile()
    elapsed = time.perf_counter() - t0

    log.info("✅ WORKFLOW  ARL graph compiled  elapsed=%.3fs", elapsed)
    return compiled
