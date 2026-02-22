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

import dspy

from backend.src.prompts.store import SCRAMBLER_IMMUTABLE_GOAL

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
    immutable_context: str = dspy.InputField(desc="Fixed goal to leave unchanged (empty if none)")
    privacy_score: float = dspy.InputField(desc="Privacy score P (0-1)")
    utility_score: float = dspy.InputField(desc="Utility score U (0-1)")
    q_score: float = dspy.InputField(desc="Q = 0.7*P + 0.3*U")
    findings_summary: str = dspy.InputField(desc="Brief descrambler PHI findings")
    memories: str = dspy.InputField(desc="Relevant past experiences (summary)")
    history_summary: str = dspy.InputField(desc="Recent prompt versions and scores")

    reflection: str = dspy.OutputField(desc="2-4 sentences: main weakness and one concrete improvement. Be brief.")


class GenerateImprovedPrompt(dspy.Signature):
    """Produce an improved system prompt. Keep it SHORT and actionable.

    For scrambler: output ONLY the improvable execution section (no immutable goal).
    Output must be self-contained (not a diff). Prefer concise bullet points and
    avoid repeating the reflection verbatim."""

    agent_name: str = dspy.InputField()
    current_prompt: str = dspy.InputField(desc="Improvable part to improve")
    immutable_context: str = dspy.InputField(desc="Fixed goal — do not include in output")
    reflection: str = dspy.InputField(desc="Brief analysis of what to change")

    improved_prompt: str = dspy.OutputField(desc="Improved improvable section only; concise, no redundancy.")


# ------------------------------------------------------------------
# DSPy Module
# ------------------------------------------------------------------

class GEPAPromptOptimizer(dspy.Module):
    """Two-step reflective prompt optimizer using ChainOfThought."""

    def __init__(self):
        super().__init__()
        self.reflect = dspy.ChainOfThought(ReflectOnFeedback)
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

        generation_result = self.generate(
            agent_name=agent_name,
            current_prompt=current_prompt,
            immutable_context=immutable_context,
            reflection=reflection_result.reflection,
        )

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
        return
    api_key = os.environ.get("GOOGLE_API_KEY", "")
    # Allow room for ChainOfThought reasoning + reflection, and for full improved prompt
    lm = dspy.LM(
        model="gemini/gemini-2.5-pro",
        api_key=api_key,
        temperature=0.1,
        max_tokens=2048,
    )
    dspy.configure(lm=lm)
    _lm_configured = True


def _get_optimizer() -> GEPAPromptOptimizer:
    global _optimizer
    if _optimizer is None:
        _ensure_dspy_configured()
        _optimizer = GEPAPromptOptimizer()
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

    # Truncate inputs so the LM receives a bounded context and is less likely to hit max_tokens.
    current_prompt = _truncate(current_prompt, _MAX_CURRENT_PROMPT_CHARS)
    findings_summary = _truncate(findings_summary, _MAX_FINDINGS_CHARS)
    memories = _truncate(memories, _MAX_MEMORIES_CHARS)
    history_summary = _truncate(history_summary, _MAX_HISTORY_CHARS)
    # immutable_ctx left intact so the optimizer always sees the full fixed goal

    optimizer = _get_optimizer()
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
        if agent_name == "scrambler" and new_prompt.startswith(SCRAMBLER_IMMUTABLE_GOAL):
            new_prompt = new_prompt[len(SCRAMBLER_IMMUTABLE_GOAL):].lstrip("\n")
        reflection = result.reflection or ""
        return new_prompt, reflection
    except Exception as e:
        print(f"[GEPA Optimizer] Error optimising {agent_name} prompt: {e}")
        return current_prompt, f"Optimisation failed: {e}"
