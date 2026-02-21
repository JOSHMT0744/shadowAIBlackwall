"""
Mem0-backed agent memory for the ARL loop.

Each agent (scrambler, descrambler) accumulates experiences across iterations
so that the GEPA prompt optimizer can draw on past successes and failures.

Note: With Gemini as the Mem0 LLM, you may occasionally see
"Error in new_retrieved_facts: Expecting property name enclosed in double quotes".
This is a known Mem0+Gemini issue (malformed JSON from the LLM during fact
extraction). The run continues; that add may be skipped. See README "Known issues".
"""

from __future__ import annotations

import atexit
import os
from typing import Any

from mem0 import Memory

_memory_instance: AgentMemory | None = None


def _build_mem0_config() -> dict:
    """Build Mem0 config using the Google Gemini provider to stay consistent
    with the rest of the backend."""
    api_key = os.environ.get("GOOGLE_API_KEY", "")
    return {
        "llm": {
            "provider": "gemini",
            "config": {
                "model": "gemini-2.5-pro",
                "api_key": api_key,
                "temperature": 0.1,
            },
        },
        "embedder": {
            "provider": "gemini",
            "config": {
                "model": "gemini-embedding-001",
                "api_key": api_key,
                "embedding_dims": 1536,
            },
        },
    }


class AgentMemory:
    """Thin wrapper around Mem0 providing per-agent experience storage."""

    def __init__(self, config: dict | None = None):
        cfg = config or _build_mem0_config()
        self.memory = Memory.from_config(cfg)

    # ------------------------------------------------------------------
    # Write
    # ------------------------------------------------------------------

    def store_experience(
        self,
        agent_name: str,
        iteration: int,
        experience_text: str,
        metadata: dict[str, Any] | None = None,
    ) -> None:
        """Persist one iteration's experience for *agent_name*."""
        meta = {"iteration": iteration, "agent": agent_name}
        if metadata:
            meta.update(metadata)
        self.memory.add(
            experience_text,
            user_id=agent_name,
            metadata=meta,
        )

    # ------------------------------------------------------------------
    # Read
    # ------------------------------------------------------------------

    def retrieve_relevant_memories(
        self,
        agent_name: str,
        query: str,
        limit: int = 5,
    ) -> list[str]:
        """Return the *limit* most relevant past experiences for *agent_name*."""
        results = self.memory.search(query, user_id=agent_name, limit=limit)
        if not results:
            return []
        entries = results.get("results", results) if isinstance(results, dict) else results
        return [r.get("memory", "") for r in entries if r.get("memory")]

    def get_iteration_history(self, agent_name: str) -> list[str]:
        """Return **all** memories for *agent_name*, ordered by recency."""
        results = self.memory.get_all(user_id=agent_name)
        if not results:
            return []
        entries = results.get("results", results) if isinstance(results, dict) else results
        return [r.get("memory", "") for r in entries if r.get("memory")]


# ------------------------------------------------------------------
# Module-level singleton
# ------------------------------------------------------------------

def get_memory_store(config: dict | None = None) -> AgentMemory:
    """Return (and lazily create) the global AgentMemory singleton."""
    global _memory_instance
    if _memory_instance is None:
        _memory_instance = AgentMemory(config)
    return _memory_instance


def close_memory_store() -> None:
    """Close the global memory store and its vector store client so QdrantClient
    cleanup runs before interpreter shutdown (avoids 'sys.meta_path is None' noise)."""
    global _memory_instance
    if _memory_instance is None:
        return
    try:
        mem = _memory_instance.memory
        if hasattr(mem, "close") and callable(getattr(mem, "close")):
            mem.close()
        else:
            for attr in ("client", "_client"):
                client = getattr(mem, attr, None)
                if client is not None and hasattr(client, "close"):
                    client.close()
                    break
            else:
                vs = getattr(mem, "vector_store", None)
                if vs is not None:
                    client = getattr(vs, "client", None) or getattr(vs, "_client", None)
                    if client is not None and hasattr(client, "close"):
                        client.close()
    except Exception:
        pass
    _memory_instance = None


atexit.register(close_memory_store)
