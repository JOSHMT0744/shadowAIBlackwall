"""Redactor agent implementation for document obfuscation."""

import time
from typing import List

from langchain_core.prompts import ChatPromptTemplate
from langchain_google_genai import ChatGoogleGenerativeAI
from pydantic import BaseModel, Field

from src.config import ALL_SENSITIVE_CATEGORIES
from src.graph.state import RedactionState
from src.logger import (
    get_logger,
    log_llm_call,
    log_llm_response,
    log_manifest_summary,
    log_node_enter,
    log_node_exit,
    log_timing,
)
from src.prompts.store import SCRAMBLER_IMMUTABLE_GOAL, get_prompt

log = get_logger(__name__)


class RedactionEntryPydantic(BaseModel):
    """Pydantic model for a single redaction entry."""

    original: str = Field(description="The original sensitive text.")
    redacted: str = Field(
        description="Abstract reference that preserves sentence flow "
        "(e.g. 'the patient', 'the admission date'). Not a surrogate value.",
    )
    category: str = Field(description="The PHI category (e.g. NAME, DATE, SSN).")
    reasoning: str = Field(
        description="Why this abstract reference was chosen and how it fits the sentence."
    )


class RedactionResult(BaseModel):
    redacted_text: str = Field(
        description="The document with all PHI replaced by short, context-aware abstract references "
        "so the text remains grammatically correct and coherent.",
    )
    manifest: List[RedactionEntryPydantic] = Field(
        description="List of all abstractions made to the text."
    )


def redactor_node(state: RedactionState) -> dict:
    """Scrambler agent node: abstract PHI with context-aware references
    while preserving semantic meaning.  Memories from prior iterations
    are injected as additional context when available."""

    iteration = state.get("iteration", 0)
    log_node_enter(log, "redactor", iteration)
    t_node_start = time.perf_counter()

    # ── Build prompt ────────────────────────────────────────────────────────
    improvable = state.get("redactor_prompt") or get_prompt(
        "scrambler", version="latest"
    )
    log.debug(
        "📝 PROMPT  source=%s  length=%d chars",
        "state" if state.get("redactor_prompt") else "store",
        len(improvable),
    )

    if improvable.startswith(SCRAMBLER_IMMUTABLE_GOAL):
        improvable = improvable[len(SCRAMBLER_IMMUTABLE_GOAL) :].lstrip("\n")
    prompt_str = SCRAMBLER_IMMUTABLE_GOAL + "\n\n" + improvable

    framework = state.get("framework", "HIPAA")
    categories = ALL_SENSITIVE_CATEGORIES.get(
        framework.upper(), ALL_SENSITIVE_CATEGORIES["HIPAA"]
    )
    categories_str = "\n".join(f"- {cat}" for cat in categories)
    prompt_str += f"\n\nTARGET CATEGORIES ({framework}):\n{categories_str}"

    log.debug(
        "🏷  FRAMEWORK  %s  categories=%d",
        framework,
        len(categories),
    )

    prompt = ChatPromptTemplate.from_messages(
        [
            ("system", prompt_str),
            ("user", "Please redact the following document:\n\n{original_document}"),
        ]
    )

    # ── LLM setup ───────────────────────────────────────────────────────────
    model_name = "gemini-2.5-pro"
    llm = ChatGoogleGenerativeAI(model=model_name, temperature=0.2)
    structured_llm = llm.with_structured_output(RedactionResult)
    chain = prompt | structured_llm

    # ── Execute chain ────────────────────────────────────────────────────────
    doc = state.get("original_text", "")
    doc_word_count = len(doc.split()) if doc else 0

    log.info(
        "✏️  SCRAMBLER  doc_length=%d chars  word_count=%d  iter=%d",
        len(doc),
        doc_word_count,
        iteration,
    )

    redacted_text = doc
    manifest: list = []

    if not doc:
        log.warning("⚠️  SCRAMBLER  received empty document — skipping LLM call")
    else:
        log_llm_call(log, model_name, "scrambler", prompt_str)
        t_llm = time.perf_counter()
        try:
            print(f"  [TRACKING] -> Scrambler: Generating redaction for text length {len(doc)}...")
            result: RedactionResult = chain.invoke({"original_document": doc})
            elapsed_llm = time.perf_counter() - t_llm

            redacted_text = result.redacted_text
            manifest = [m.model_dump() for m in result.manifest]
            
            print(f"  [TRACKING] -> Scrambler: Manifest generated with {len(manifest)} items. Redacted length: {len(redacted_text)}")

            log_llm_response(
                log,
                agent="scrambler",
                response_preview=redacted_text,
                elapsed_sec=elapsed_llm,
            )
            log.info(
                "✏️  SCRAMBLER RESULT  manifest_entries=%d  redacted_length=%d chars  elapsed=%.3fs",
                len(manifest),
                len(redacted_text),
                elapsed_llm,
            )
            log_manifest_summary(log, manifest, label="Scrambler Manifest")

            # Log each manifest entry at DEBUG level
            for i, entry in enumerate(manifest):
                log.debug(
                    "   [%02d] %-20s → %-30s  cat=%-25s  reason=%s",
                    i + 1,
                    repr(entry.get("original", "")[:20]),
                    repr(entry.get("redacted", "")[:30]),
                    entry.get("category", "UNKNOWN"),
                    entry.get("reasoning", "")[:80],
                )

        except Exception as exc:
            elapsed_llm = time.perf_counter() - t_llm
            log.error(
                "✖  SCRAMBLER  LLM call failed after %.3fs: %s",
                elapsed_llm,
                exc,
                exc_info=True,
            )

    elapsed_node = time.perf_counter() - t_node_start
    log_node_exit(
        log,
        "redactor",
        iteration,
        elapsed_node,
        extra_summary=f"manifest={len(manifest)} entries",
    )

    return {
        "redacted_text": redacted_text,
        "redaction_manifest": manifest,
    }
