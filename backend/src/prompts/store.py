import os
from pathlib import Path

from src.prompts.history import get_best_prompt, get_latest_prompt

PROMPTS_BASE_DIR = Path(__file__).parent
PROMPTS_V0_DIR = PROMPTS_BASE_DIR / "v0"

# Default fallback prompts in case files are missing
DEFAULT_SCRAMBLER = """You are an expert data sanitization and obfuscation agent. Your primary goal is to take an input document containing confidential or sensitive information and replace that sensitive information with realistic, contextually appropriate obfuscated data.

CRITICAL OBJECTIVES:
1. INFORMATION PROTECTION: You must NEVER reveal the true sensitive data in your final redacted output.
2. SEMANTIC PRESERVATION: The resulting document must remain readable, grammatically correct, and retain its overall meaning and structural flow.
3. REALISM: Replace PHI with plausible surrogates. Do not use generic placeholders.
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

_DEFAULTS = {
    "scrambler": DEFAULT_SCRAMBLER,
    "descrambler": DEFAULT_DESCRAMBLER,
    "supervisor": DEFAULT_SUPERVISOR,
}


def get_prompt(agent_name: str, version: str = "latest") -> str:
    """Load the prompt for *agent_name*.

    Resolution order:
      1. Structured JSON history (best or latest depending on *version*).
      2. Versioned .txt file on disk (``latest/`` or ``v0/``).
      3. Hard-coded default constant.
    """
    # 1 -- structured history
    if version == "best":
        hist_prompt = get_best_prompt(agent_name)
        if hist_prompt:
            return hist_prompt

    hist_prompt = get_latest_prompt(agent_name)
    if hist_prompt:
        return hist_prompt

    # 2 -- file-based versions
    version_dir = PROMPTS_BASE_DIR / version
    if not version_dir.exists() and version == "latest":
        version_dir = PROMPTS_V0_DIR

    file_path = version_dir / f"{agent_name}.txt"
    if file_path.exists():
        return file_path.read_text(encoding="utf-8")

    # 3 -- hard-coded defaults
    return _DEFAULTS.get(agent_name, "")


def save_prompt(agent_name: str, content: str, version: str = "latest"):
    """Save *content* as the prompt file for *agent_name* at *version*."""
    version_dir = PROMPTS_BASE_DIR / version
    os.makedirs(version_dir, exist_ok=True)
    file_path = version_dir / f"{agent_name}.txt"
    file_path.write_text(content, encoding="utf-8")


def append_patch_to_history(agent_name: str, patch_text: str):
    """Append *patch_text* to the legacy plain-text history file."""
    history_dir = PROMPTS_BASE_DIR / "history"
    os.makedirs(history_dir, exist_ok=True)
    file_path = history_dir / f"{agent_name}_history.txt"
    with open(file_path, "a", encoding="utf-8") as f:
        f.write(patch_text + "\n")
