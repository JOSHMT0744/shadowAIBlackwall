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
import time
from typing import Any

from mem0 import Memory

from src.logger import (
    get_logger,
    log_memory_retrieve,
    log_memory_store,
)

log = get_logger(__name__)

_memory_instance: AgentMemory | None = None


def _build_mem0_config() -> dict:
    """Build Mem0 config using the Google Gemini provider to stay consistent
    with the rest of the backend."""
    api_key = os.environ.get("GOOGLE_API_KEY", "")
    key_preview = f"{api_key[:6]}…{api_key[-4:]}" if len(api_key) > 10 else "(not set)"
    log.debug(
        "🧠 MEM0 CONFIG  llm=gemini-2.5-pro  embedder=gemini-embedding-001  api_key=%s",
        key_preview,
    )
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
        log.info("🧠 MEMORY INIT  initialising Mem0 Memory instance…")
        t0 = time.perf_counter()
        try:
            self.memory = Memory.from_config(cfg)
            elapsed = time.perf_counter() - t0
            log.info("🧠 MEMORY INIT  Mem0 ready  elapsed=%.3fs", elapsed)
        except Exception as exc:
            elapsed = time.perf_counter() - t0
            log.error(
                "✖  MEMORY INIT  failed to initialise Mem0 after %.3fs: %s",
                elapsed,
                exc,
                exc_info=True,
            )
            raise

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

        log_memory_store(log, agent_name, iteration, experience_text)
        log.debug(
            "🧠 MEM STORE  agent=%-12s  iter=%d  metadata=%s",
            agent_name,
            iteration,
            {k: v for k, v in meta.items() if k != "agent"},
        )

        t0 = time.perf_counter()
        try:
            self.memory.add(
                experience_text,
                user_id=agent_name,
                metadata=meta,
            )
            elapsed = time.perf_counter() - t0
            log.debug(
                "🧠 MEM STORE  OK  agent=%-12s  iter=%d  elapsed=%.3fs",
                agent_name,
                iteration,
                elapsed,
            )
        except Exception as exc:
            elapsed = time.perf_counter() - t0
            log.warning(
                "⚠️  MEM STORE  agent=%-12s  iter=%d  failed after %.3fs: %s",
                agent_name,
                iteration,
                elapsed,
                exc,
            )
            # Non-fatal — Mem0+Gemini JSON parse errors are expected occasionally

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
        log.debug(
            "🧠 MEM FETCH  agent=%-12s  limit=%d  query=%r",
            agent_name,
            limit,
            query[:100],
        )

        t0 = time.perf_counter()
        try:
            results = self.memory.search(query, user_id=agent_name, limit=limit)
            elapsed = time.perf_counter() - t0

            if not results:
                log.debug(
                    "🧠 MEM FETCH  agent=%-12s  results=0  elapsed=%.3fs",
                    agent_name,
                    elapsed,
                )
                return []

            entries = (
                results.get("results", results)
                if isinstance(results, dict)
                else results
            )
            memories = [r.get("memory", "") for r in entries if r.get("memory")]

            log_memory_retrieve(log, agent_name, query, len(memories))
            log.debug(
                "🧠 MEM FETCH  agent=%-12s  found=%d  elapsed=%.3fs",
                agent_name,
                len(memories),
                elapsed,
            )

            if memories:
                log.debug(
                    "🧠 MEM FETCH  top result (preview): %s",
                    memories[0][:150] if memories[0] else "(empty)",
                )

            return memories

        except Exception as exc:
            elapsed = time.perf_counter() - t0
            log.warning(
                "⚠️  MEM FETCH  agent=%-12s  failed after %.3fs: %s",
                agent_name,
                elapsed,
                exc,
            )
            return []

    def get_iteration_history(self, agent_name: str) -> list[str]:
        """Return **all** memories for *agent_name*, ordered by recency."""
        log.debug("🧠 MEM HISTORY  agent=%-12s  fetching all memories…", agent_name)
        t0 = time.perf_counter()

        try:
            results = self.memory.get_all(user_id=agent_name)
            elapsed = time.perf_counter() - t0

            if not results:
                log.debug(
                    "🧠 MEM HISTORY  agent=%-12s  results=0  elapsed=%.3fs",
                    agent_name,
                    elapsed,
                )
                return []

            entries = (
                results.get("results", results)
                if isinstance(results, dict)
                else results
            )
            memories = [r.get("memory", "") for r in entries if r.get("memory")]

            log.debug(
                "🧠 MEM HISTORY  agent=%-12s  total=%d  elapsed=%.3fs",
                agent_name,
                len(memories),
                elapsed,
            )
            return memories

        except Exception as exc:
            elapsed = time.perf_counter() - t0
            log.warning(
                "⚠️  MEM HISTORY  agent=%-12s  failed after %.3fs: %s",
                agent_name,
                elapsed,
                exc,
            )
            return []


# ------------------------------------------------------------------
# Module-level singleton
# ------------------------------------------------------------------


def get_memory_store(config: dict | None = None) -> AgentMemory:
    """Return (and lazily create) the global AgentMemory singleton."""
    global _memory_instance
    if _memory_instance is None:
        log.info("🧠 MEMORY  creating global AgentMemory singleton…")
        _memory_instance = AgentMemory(config)
        log.info("🧠 MEMORY  singleton ready")
    else:
        log.debug("🧠 MEMORY  returning existing singleton")
    return _memory_instance


def close_memory_store() -> None:
    """Close the global memory store and its vector store client so QdrantClient
    cleanup runs before interpreter shutdown (avoids 'sys.meta_path is None' noise)."""
    global _memory_instance
    if _memory_instance is None:
        log.debug("🧠 MEMORY CLOSE  no active instance, skipping")
        return

    log.info("🧠 MEMORY CLOSE  shutting down Mem0 memory store…")
    t0 = time.perf_counter()

    try:
        mem = _memory_instance.memory
        if hasattr(mem, "close") and callable(getattr(mem, "close")):
            mem.close()
            log.debug("🧠 MEMORY CLOSE  called mem.close()")
        else:
            for attr in ("client", "_client"):
                client = getattr(mem, attr, None)
                if client is not None and hasattr(client, "close"):
                    client.close()
                    log.debug("🧠 MEMORY CLOSE  closed via mem.%s.close()", attr)
                    break
            else:
                vs = getattr(mem, "vector_store", None)
                if vs is not None:
                    client = getattr(vs, "client", None) or getattr(vs, "_client", None)
                    if client is not None and hasattr(client, "close"):
                        client.close()
                        log.debug("🧠 MEMORY CLOSE  closed via vector_store client")
    except Exception as exc:
        log.warning("⚠️  MEMORY CLOSE  error during shutdown (non-fatal): %s", exc)
    finally:
        _memory_instance = None
        elapsed = time.perf_counter() - t0
        log.info("🧠 MEMORY CLOSE  done  elapsed=%.3fs", elapsed)


atexit.register(close_memory_store)
