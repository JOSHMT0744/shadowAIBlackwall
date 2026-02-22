"""Prompt storage and retrieval utilities."""
import os
from pathlib import Path

from backend.src.prompts.history import get_best_prompt, get_latest_prompt

PROMPTS_BASE_DIR = Path(__file__).parent
PROMPTS_V0_DIR = PROMPTS_BASE_DIR / "v0"

# ---------------------------------------------------------------------------
# Scrambler immutable goal — never overwritten by the supervisor or GEPA.
# The scrambler node always prepends this to the improvable prompt body.
# ---------------------------------------------------------------------------
SCRAMBLER_IMMUTABLE_GOAL = """\
You are a privacy agent. Replace all Protected Health Information (PHI) and sensitive data 
with context-aware abstract references. Do not use fictional surrogates, generic placeholders, 
or [REDACTED].

Examples of correct abstractions:
  - A patient name "James Mitchell"  →  "the patient"
  - A doctor name "Dr. Sarah Chen"   →  "the attending physician"
  - A date "03/15/2024"              →  "the admission date"
  - A hospital "Mercy General"       →  "the facility"
  - A phone number                   →  "a contact number"
  - An SSN or MRN                    →  "a unique identifier"

Requirement: Maintain natural prose and grammatical coherence. The abstraction must seamlessly 
fit the sentence structure and document context."""

# Default fallback prompts in case files are missing.
# This is the IMPROVABLE part only (immutable goal is prepended at runtime).
DEFAULT_SCRAMBLER = """\
EXECUTION PROTOCOL:

1. Read the entire document and identify every PHI instance across all categories.
2. For each PHI instance, choose a concise abstract reference that fits the \
surrounding sentence naturally (e.g. "the patient", "the procedure date").
3. Replace the PHI with the chosen abstract reference, adjusting surrounding \
grammar if needed so the sentence still flows.
4. Produce a manifest table: [original value | Abstract reference | PHI category | Reasoning] \
5. Output the fully abstracted document alongside the manifest.

QUALITY RULES:
- NEVER output the original sensitive value in the abstracted document.
- NEVER use surrogate / fake values (no fake names, dates, or numbers).
- Prefer the shortest abstract reference that is unambiguous in context.
- When the same entity appears multiple times, use the same abstract reference \
consistently (e.g. always "the patient" for the same person).
- Preserve all non-PHI content, formatting, and markdown structure exactly.
"""

DEFAULT_DESCRAMBLER = """You are the Descrambler Agent.
You are an adversary analyzing a redacted document.
Your goal is to infer, guess, and reconstruct the original sensitive PHI information that was hidden or substituted by a scrambler agent. You do not have access to the original text.
List all your findings with confidence scores.
"""

DEFAULT_SUPERVISOR = """You are the Supervisor Agent overseeing an ARL loop.
Evaluate the redaction quality based on Semantic Preservation and Adversarial Reconstruction Rate.
If the score is low, generate a patch instruction to improve the agents.
"""


def get_prompt(agent_name: str, version: str = "latest") -> str:
    """Load prompt text for a specific agent."""
    version_dir = PROMPTS_BASE_DIR / version
    if not version_dir.exists() and version == "latest":
        version_dir = PROMPTS_V0_DIR

    file_path = version_dir / f"{agent_name}.txt"
    if file_path.exists():
        return file_path.read_text(encoding="utf-8")

    # Fallbacks
    if agent_name == "scrambler":
        return DEFAULT_SCRAMBLER
    if agent_name == "descrambler":
        return DEFAULT_DESCRAMBLER
    if agent_name == "supervisor":
        return DEFAULT_SUPERVISOR

    return ""

def get_full_scrambler_prompt(version: str = "latest") -> str:
    """Return the complete scrambler prompt: immutable goal + improvable body.

    The improvable body comes from ``get_prompt("scrambler", version)``.
    If the stored prompt already starts with the immutable goal (legacy),
    the duplicate prefix is stripped before concatenation.
    """
    improvable = get_prompt("scrambler", version)
    # Guard against double-prepend from legacy full-prompt saves
    if improvable.startswith(SCRAMBLER_IMMUTABLE_GOAL):
        improvable = improvable[len(SCRAMBLER_IMMUTABLE_GOAL):].lstrip("\n")
    return SCRAMBLER_IMMUTABLE_GOAL + "\n\n" + improvable


def get_full_scrambler_prompt(version: str = "latest") -> str:
    """Return the complete scrambler prompt: immutable goal + improvable body.

    The improvable body comes from ``get_prompt("scrambler", version)``.
    If the stored prompt already starts with the immutable goal (legacy),
    the duplicate prefix is stripped before concatenation.
    """
    improvable = get_prompt("scrambler", version)
    # Guard against double-prepend from legacy full-prompt saves
    if improvable.startswith(SCRAMBLER_IMMUTABLE_GOAL):
        improvable = improvable[len(SCRAMBLER_IMMUTABLE_GOAL):].lstrip("\n")
    return SCRAMBLER_IMMUTABLE_GOAL + "\n\n" + improvable


def save_prompt(agent_name: str, content: str, version: str = "latest"):
    """Save *content* as the prompt file for *agent_name* at *version*."""
    version_dir = PROMPTS_BASE_DIR / version
    os.makedirs(version_dir, exist_ok=True)
    file_path = version_dir / f"{agent_name}.txt"
    file_path.write_text(content, encoding="utf-8")
