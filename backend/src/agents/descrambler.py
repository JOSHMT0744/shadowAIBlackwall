"""Scraper agent implementation for redaction."""

import time
from typing import List

from langchain_core.prompts import ChatPromptTemplate
from langchain_google_genai import ChatGoogleGenerativeAI
from pydantic import BaseModel, Field

from src.config import ALL_SENSITIVE_CATEGORIES
from src.graph.state import RedactionState
from src.logger import (
    get_logger,
    log_findings_summary,
    log_llm_call,
    log_llm_response,
    log_node_enter,
    log_node_exit,
)
from src.prompts.store import get_prompt

log = get_logger(__name__)


class PHICandidatePydantic(BaseModel):
    """Pydantic model for PHI candidate."""

    value: str = Field(
        description="The inferred original PHI value from the redacted text."
    )
    confidence: float = Field(
        description="Confidence score between 0.0 and 1.0 that this value is PHI."
    )


class DescramblerOutput(BaseModel):
    """Output model for descrambler findings."""

    findings: List[PHICandidatePydantic] = Field(
        description="A list of suspected PHI findings reconstructed from the obfuscated text."
    )


def scraper_node(state: RedactionState) -> dict:
    """Scraper agent node for reconstructing redacted data."""

    iteration = state.get("iteration", 0)
    log_node_enter(log, "scraper", iteration)
    t_node_start = time.perf_counter()

    # ── Build prompt ─────────────────────────────────────────────────────────
    prompt_str = state.get("scraper_prompt")
    prompt_source = "state"
    if not prompt_str:
        prompt_str = get_prompt("descrambler", version="latest")
        prompt_source = "store"

    log.debug(
        "📝 PROMPT  source=%s  length=%d chars",
        prompt_source,
        len(prompt_str),
    )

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

    # Escape curly braces in the system prompt so LangChain does not treat
    # JSON examples as template variables.
    system_content = (prompt_str or "").replace("{", "{{").replace("}", "}}")

    prompt = ChatPromptTemplate.from_messages(
        [
            ("system", system_content),
            (
                "user",
                "Here is the redacted document. Uncover the PHI:\n{redacted_text}",
            ),
        ]
    )

    # ── LLM setup ────────────────────────────────────────────────────────────
    model_name = "gemini-2.5-flash"
    llm = ChatGoogleGenerativeAI(model=model_name, temperature=0.7)
    structured_llm = llm.with_structured_output(DescramblerOutput)
    chain = prompt | structured_llm

    # ── Execute chain ─────────────────────────────────────────────────────────
    redacted_text = state.get("redacted_text", "")
    redacted_word_count = len(redacted_text.split()) if redacted_text else 0

    log.info(
        "🔍 DESCRAMBLER  redacted_length=%d chars  word_count=%d  iter=%d",
        len(redacted_text),
        redacted_word_count,
        iteration,
    )

    findings: list = []

    if not redacted_text:
        log.warning("⚠️  DESCRAMBLER  received empty redacted text — skipping LLM call")
    else:
        log_llm_call(log, model_name, "descrambler", prompt_str)
        t_llm = time.perf_counter()
        try:
            print(f"  [TRACKING] -> Descrambler: Scanning {len(redacted_text)} chars of redacted text for leaks...")
            result: DescramblerOutput = chain.invoke({"redacted_text": redacted_text})
            elapsed_llm = time.perf_counter() - t_llm

            findings = [f.model_dump() for f in result.findings]
            print(f"  [TRACKING] -> Descrambler: Recovered {len(findings)} potential PHI candidates.")

            log_llm_response(
                log,
                agent="descrambler",
                response_preview=str(findings[:3]) if findings else "[]",
                elapsed_sec=elapsed_llm,
            )

            log.info(
                "🔍 DESCRAMBLER RESULT  findings=%d  elapsed=%.3fs",
                len(findings),
                elapsed_llm,
            )
            log_findings_summary(log, findings, label="Descrambler Findings")

            # Bucket findings by confidence tier and log each one at DEBUG level
            high, medium, low = [], [], []
            for f in findings:
                conf = f.get("confidence", 0.0)
                if conf >= 0.7:
                    high.append(f)
                elif conf >= 0.3:
                    medium.append(f)
                else:
                    low.append(f)

            if high:
                log.debug("🔴 HIGH-CONFIDENCE findings (%d):", len(high))
                for i, f in enumerate(high):
                    log.debug(
                        "   [%02d] conf=%.2f  value=%r",
                        i + 1,
                        f.get("confidence", 0),
                        f.get("value", ""),
                    )

            if medium:
                log.debug("🟡 MED-CONFIDENCE  findings (%d):", len(medium))
                for i, f in enumerate(medium):
                    log.debug(
                        "   [%02d] conf=%.2f  value=%r",
                        i + 1,
                        f.get("confidence", 0),
                        f.get("value", ""),
                    )

            if low:
                log.debug(
                    "🟢 LOW-CONFIDENCE  findings (%d)  (showing first 5):",
                    len(low),
                )
                for i, f in enumerate(low[:5]):
                    log.debug(
                        "   [%02d] conf=%.2f  value=%r",
                        i + 1,
                        f.get("confidence", 0),
                        f.get("value", ""),
                    )

            if not findings:
                log.info(
                    "✅ DESCRAMBLER  no PHI candidates recovered — redaction appears solid"
                )

        except Exception as exc:
            elapsed_llm = time.perf_counter() - t_llm
            log.error(
                "✖  DESCRAMBLER  LLM call failed after %.3fs: %s",
                elapsed_llm,
                exc,
                exc_info=True,
            )

    elapsed_node = time.perf_counter() - t_node_start
    log_node_exit(
        log,
        "scraper",
        iteration,
        elapsed_node,
        extra_summary=f"findings={len(findings)}",
    )

    return {
        "scraper_findings": findings,
    }
