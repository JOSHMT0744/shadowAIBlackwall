"""
DSPy GEPA-style reflective prompt optimizer.

Instead of naively appending patches, the optimizer:
1. Reflects on the current prompt, scores, descrambler findings, and
   retrieved Mem0 memories to diagnose weaknesses.
2. Generates a *complete* improved system prompt (not a patch).

This mirrors the reflective evolution approach from the DSPy GEPA
PAPILLON tutorial, adapted for the shadowAIBlackwall ARL loop.
"""

from __future__ import annotations

import os
import time

import dspy

from src.logger import get_logger, log_optimizer_step, log_timing
from src.prompts.store import SCRAMBLER_IMMUTABLE_GOAL

log = get_logger(__name__)

# Input length caps to keep DSPy context small and reduce LM output length (avoid truncation).
_MAX_FINDINGS_CHARS = 500
_MAX_MEMORIES_CHARS = 600
_MAX_HISTORY_CHARS = 500
_MAX_CURRENT_PROMPT_CHARS = 2400


def _truncate(s: str, max_chars: int, suffix: str = "...") -> str:
    s = (s or "").strip()
    if len(s) <= max_chars:
        return s
    return s[: max_chars - len(suffix)].rstrip() + suffix


# ------------------------------------------------------------------
# DSPy Signatures
# ------------------------------------------------------------------


class ReflectOnFeedback(dspy.Signature):
    """Analyse the current prompt's performance. Output a SHORT analysis.

    Keep analysis to 2-4 sentences: state the main weakness and one concrete
    improvement. Do not repeat the prompt or list all findings. For the scrambler,
    do not propose changes to the fixed immutable goal (see immutable_context)."""

    agent_name: str = dspy.InputField(desc="Which agent (scrambler or descrambler)")
    current_prompt: str = dspy.InputField(desc="Improvable part of the system prompt")
    immutable_context: str = dspy.InputField(
        desc="Fixed goal to leave unchanged (empty if none)"
    )
    privacy_score: float = dspy.InputField(desc="Privacy score P (0-1)")
    utility_score: float = dspy.InputField(desc="Utility score U (0-1)")
    q_score: float = dspy.InputField(desc="Q = 0.7*P + 0.3*U")
    findings_summary: str = dspy.InputField(desc="Brief descrambler PHI findings")
    memories: str = dspy.InputField(desc="Relevant past experiences (summary)")
    history_summary: str = dspy.InputField(desc="Recent prompt versions and scores")

    reflection: str = dspy.OutputField(
        desc="2-4 sentences: main weakness and one concrete improvement. Be brief."
    )


class GenerateImprovedPrompt(dspy.Signature):
    """Produce an improved system prompt. Keep it SHORT and actionable.

    For scrambler: output ONLY the improvable execution section (no immutable goal).
    Output must be self-contained (not a diff). Prefer concise bullet points and
    avoid repeating the reflection verbatim."""

    agent_name: str = dspy.InputField()
    current_prompt: str = dspy.InputField(desc="Improvable part to improve")
    immutable_context: str = dspy.InputField(
        desc="Fixed goal — do not include in output"
    )
    reflection: str = dspy.InputField(desc="Brief analysis of what to change")

    improved_prompt: str = dspy.OutputField(
        desc="Improved improvable section only; concise, no redundancy."
    )


# ------------------------------------------------------------------
# DSPy Module
# ------------------------------------------------------------------


class GEPAPromptOptimizer(dspy.Module):
    """Two-step reflective prompt optimizer."""

    def __init__(self):
        super().__init__()
        self.reflect = dspy.Predict(ReflectOnFeedback)
        self.generate = dspy.Predict(GenerateImprovedPrompt)

    def forward(
        self,
        agent_name: str,
        current_prompt: str,
        privacy_score: float,
        utility_score: float,
        q_score: float,
        findings_summary: str,
        memories: str,
        history_summary: str,
        immutable_context: str = "",
    ) -> dspy.Prediction:

        # ── Step 1: Reflection ────────────────────────────────────────────────
        log_optimizer_step(
            log,
            agent_name,
            "reflect",
            f"P={privacy_score:.4f}  U={utility_score:.4f}  Q={q_score:.4f}",
        )
        t_reflect = time.perf_counter()

        try:
            reflection_result = self.reflect(
                agent_name=agent_name,
                current_prompt=current_prompt,
                immutable_context=immutable_context,
                privacy_score=privacy_score,
                utility_score=utility_score,
                q_score=q_score,
                findings_summary=findings_summary,
                memories=memories,
                history_summary=history_summary,
            )
            reflect_elapsed = time.perf_counter() - t_reflect
            log_optimizer_step(
                log,
                agent_name,
                "reflect_done",
                f"elapsed={reflect_elapsed:.3f}s  reflection_len={len(reflection_result.reflection)}",
            )
            log.debug(
                "⚙️  REFLECTION OUTPUT  agent=%-12s:\n    %s",
                agent_name,
                (reflection_result.reflection or "")[:400],
            )
        except Exception as exc:
            reflect_elapsed = time.perf_counter() - t_reflect
            log.error(
                "✖  GEPA REFLECT  agent=%-12s  failed after %.3fs: %s",
                agent_name,
                reflect_elapsed,
                exc,
                exc_info=True,
            )
            raise

        # ── Step 2: Prompt generation ─────────────────────────────────────────
        log_optimizer_step(
            log,
            agent_name,
            "generate",
            f"reflection_len={len(reflection_result.reflection)}",
        )
        t_generate = time.perf_counter()

        try:
            generation_result = self.generate(
                agent_name=agent_name,
                current_prompt=current_prompt,
                immutable_context=immutable_context,
                reflection=reflection_result.reflection,
            )
            generate_elapsed = time.perf_counter() - t_generate
            new_prompt = generation_result.improved_prompt or ""
            prompt_changed = new_prompt.strip() != current_prompt.strip()

            log_optimizer_step(
                log,
                agent_name,
                "generate_done",
                (
                    f"elapsed={generate_elapsed:.3f}s  "
                    f"new_len={len(new_prompt)}  "
                    f"changed={prompt_changed}"
                ),
            )
            log.debug(
                "⚙️  GENERATED PROMPT (preview)  agent=%-12s:\n    %s",
                agent_name,
                new_prompt[:300] if new_prompt else "(empty)",
            )

            if not prompt_changed:
                log.warning(
                    "⚠️  GEPA  agent=%-12s  generated prompt is identical to current — "
                    "LM may not have found improvements",
                    agent_name,
                )

        except Exception as exc:
            generate_elapsed = time.perf_counter() - t_generate
            log.error(
                "✖  GEPA GENERATE  agent=%-12s  failed after %.3fs: %s",
                agent_name,
                generate_elapsed,
                exc,
                exc_info=True,
            )
            raise

        return dspy.Prediction(
            reflection=reflection_result.reflection,
            improved_prompt=generation_result.improved_prompt,
        )


# ------------------------------------------------------------------
# Module-level singleton & convenience function
# ------------------------------------------------------------------

_optimizer: GEPAPromptOptimizer | None = None
_lm_configured = False


def _ensure_dspy_configured() -> None:
    """Configure DSPy with Google Gemini once."""
    global _lm_configured
    if _lm_configured:
        log.debug("⚙️  DSPy  already configured — skipping re-configuration")
        return

    log.info("⚙️  DSPy  configuring LM (gemini/gemini-2.5-flash)…")
    api_key = os.environ.get("GOOGLE_API_KEY", "")
    key_preview = f"{api_key[:6]}…{api_key[-4:]}" if len(api_key) > 10 else "(not set)"
    log.debug(
        "⚙️  DSPy  GOOGLE_API_KEY=%s  temperature=0.1  max_tokens=2048", key_preview
    )

    t0 = time.perf_counter()
    try:
        lm = dspy.LM(
            model="gemini/gemini-2.5-flash",
            api_key=api_key,
            temperature=0.1,
            max_tokens=2048,
        )
        dspy.configure(lm=lm)
        _lm_configured = True
        elapsed = time.perf_counter() - t0
        log.info("⚙️  DSPy  LM configured  elapsed=%.3fs", elapsed)
    except Exception as exc:
        elapsed = time.perf_counter() - t0
        log.error(
            "✖  DSPy  LM configuration failed after %.3fs: %s",
            elapsed,
            exc,
            exc_info=True,
        )
        raise


def _get_optimizer() -> GEPAPromptOptimizer:
    global _optimizer
    if _optimizer is None:
        log.info("⚙️  GEPA  instantiating GEPAPromptOptimizer…")
        _ensure_dspy_configured()
        _optimizer = GEPAPromptOptimizer()
        log.info("⚙️  GEPA  optimizer ready")
    else:
        log.debug("⚙️  GEPA  returning existing optimizer instance")
    return _optimizer


def optimize_prompt(
    agent_name: str,
    current_prompt: str,
    privacy_score: float,
    utility_score: float,
    q_score: float,
    findings_summary: str,
    memories: str,
    history_summary: str,
) -> tuple[str, str]:
    """Run the GEPA reflective optimiser and return (new_prompt, reflection).

    For the scrambler, ``current_prompt`` should be the **improvable** part
    only.  The immutable goal is passed as context so the optimizer knows
    the fixed constraints but does not reproduce them in its output.

    Returns the *current_prompt* unchanged if the optimiser raises.
    """
    immutable_ctx = SCRAMBLER_IMMUTABLE_GOAL if agent_name == "scrambler" else ""

    log.info(
        "⚙️  OPTIMIZE  agent=%-12s  P=%.4f  U=%.4f  Q=%.4f",
        agent_name,
        privacy_score,
        utility_score,
        q_score,
    )
    log.debug(
        "⚙️  OPTIMIZE  agent=%-12s  prompt_len=%d  findings_len=%d  "
        "memories_len=%d  history_len=%d",
        agent_name,
        len(current_prompt),
        len(findings_summary),
        len(memories),
        len(history_summary),
    )

    # Truncate inputs so the LM receives a bounded context
    original_prompt_len = len(current_prompt)
    current_prompt = _truncate(current_prompt, _MAX_CURRENT_PROMPT_CHARS)
    findings_summary = _truncate(findings_summary, _MAX_FINDINGS_CHARS)
    memories = _truncate(memories, _MAX_MEMORIES_CHARS)
    history_summary = _truncate(history_summary, _MAX_HISTORY_CHARS)

    if len(current_prompt) < original_prompt_len:
        log.debug(
            "⚙️  OPTIMIZE  agent=%-12s  prompt truncated from %d → %d chars",
            agent_name,
            original_prompt_len,
            len(current_prompt),
        )

    optimizer = _get_optimizer()
    t_total = time.perf_counter()

    try:
        result = optimizer(
            agent_name=agent_name,
            current_prompt=current_prompt,
            privacy_score=privacy_score,
            utility_score=utility_score,
            q_score=q_score,
            findings_summary=findings_summary,
            memories=memories,
            history_summary=history_summary,
            immutable_context=immutable_ctx,
        )

        new_prompt = result.improved_prompt or current_prompt

        # Strip immutable goal if the model included it despite instructions
        stripped = False
        if agent_name == "scrambler" and new_prompt.startswith(
            SCRAMBLER_IMMUTABLE_GOAL
        ):
            new_prompt = new_prompt[len(SCRAMBLER_IMMUTABLE_GOAL) :].lstrip("\n")
            stripped = True
            log.warning(
                "⚠️  OPTIMIZE  agent=scrambler  LM included immutable goal in output — stripped it"
            )

        reflection = result.reflection or ""
        total_elapsed = time.perf_counter() - t_total

        log.info(
            "✅ OPTIMIZE  agent=%-12s  total_elapsed=%.3fs  "
            "new_prompt_len=%d  reflection_len=%d  immutable_stripped=%s",
            agent_name,
            total_elapsed,
            len(new_prompt),
            len(reflection),
            stripped,
        )

        return new_prompt, reflection

    except Exception as exc:
        total_elapsed = time.perf_counter() - t_total
        log.error(
            "✖  OPTIMIZE  agent=%-12s  failed after %.3fs: %s",
            agent_name,
            total_elapsed,
            exc,
            exc_info=True,
        )
        log.warning(
            "⚠️  OPTIMIZE  agent=%-12s  returning unchanged prompt as fallback",
            agent_name,
        )
        return current_prompt, f"Optimisation failed: {exc}"
