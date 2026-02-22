"""
Structured JSON-based prompt history store.

Each agent's prompt evolution is tracked in
  backend/src/prompts/history/{agent_name}_history.json

Every entry records the prompt text, iteration, Q-score achieved, and
the GEPA reflection that motivated the change.
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

HISTORY_DIR = Path(__file__).parent / "history"


def _ensure_dir() -> None:
    HISTORY_DIR.mkdir(parents=True, exist_ok=True)


def _history_path(agent_name: str) -> Path:
    return HISTORY_DIR / f"{agent_name}_history.json"


def _load_history(agent_name: str) -> list[dict[str, Any]]:
    path = _history_path(agent_name)
    if not path.exists():
        return []
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def _write_history(agent_name: str, history: list[dict[str, Any]]) -> None:
    _ensure_dir()
    path = _history_path(agent_name)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(history, f, indent=2, ensure_ascii=False)


# ------------------------------------------------------------------
# Public API
# ------------------------------------------------------------------

def save_prompt_version(
    agent_name: str,
    prompt: str,
    iteration: int,
    q_score: float,
    reflection: str = "",
) -> None:
    """Append a new version entry to the agent's prompt history."""
    history = _load_history(agent_name)

    is_best = all(q_score >= entry.get("q_score", 0.0) for entry in history)

    if is_best:
        for entry in history:
            entry["is_best"] = False

    history.append({
        "iteration": iteration,
        "prompt": prompt,
        "q_score": q_score,
        "reflection": reflection,
        "is_best": is_best,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })
    _write_history(agent_name, history)


def get_prompt_history(agent_name: str) -> list[dict[str, Any]]:
    """Return the full prompt history for *agent_name*."""
    return _load_history(agent_name)


def get_best_prompt(agent_name: str) -> str | None:
    """Return the prompt text that achieved the highest Q-score, or None."""
    history = _load_history(agent_name)
    if not history:
        return None
    best = max(history, key=lambda e: e.get("q_score", 0.0))
    return best.get("prompt")


def get_latest_prompt(agent_name: str) -> str | None:
    """Return the most recently saved prompt, or None."""
    history = _load_history(agent_name)
    if not history:
        return None
    return history[-1].get("prompt")


def get_history_summary(agent_name: str, last_n: int = 3, max_reflection_chars: int = 100) -> str:
    """Return a short human-readable summary of the last *last_n* prompt versions
    for GEPA (kept brief to avoid LM truncation)."""
    history = _load_history(agent_name)
    if not history:
        return "No prompt history available."

    recent = history[-last_n:]
    lines: list[str] = []
    for entry in recent:
        marker = " [BEST]" if entry.get("is_best") else ""
        lines.append(
            f"- Iteration {entry['iteration']}: Q={entry['q_score']:.3f}{marker}"
        )
        if entry.get("reflection"):
            r = entry["reflection"][:max_reflection_chars]
            if len(entry["reflection"]) > max_reflection_chars:
                r += "..."
            lines.append(f"  Reflection: {r}")
    return "\n".join(lines)
