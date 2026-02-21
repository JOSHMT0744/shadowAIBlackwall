from __future__ import annotations

from typing import List

from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.prompts import ChatPromptTemplate
from pydantic import BaseModel, Field

from src.graph.state import RedactionState
from src.prompts.store import get_prompt
from src.config import ALL_SENSITIVE_CATEGORIES


class RedactionEntryPydantic(BaseModel):
    original: str = Field(description="The original sensitive text.")
    redacted: str = Field(description="The obfuscated/surrogate text used as a replacement.")
    category: str = Field(description="The HIPAA category (e.g. NAME, DATE, SSN).")
    reasoning: str = Field(description="Why this substitution was chosen.")


class RedactionResult(BaseModel):
    redacted_text: str = Field(description="The finalized obfuscated document with realistic fake substitutions.")
    manifest: List[RedactionEntryPydantic] = Field(description="List of all redactions made to the text.")


def scrambler_node(state: RedactionState) -> dict:
    """Scrambler agent node: obfuscate sensitive information while
    preserving semantic meaning.  Memories from prior iterations are
    injected as additional context when available."""

    llm = ChatGoogleGenerativeAI(model="gemini-2.0-flash", temperature=0.1)
    structured_llm = llm.with_structured_output(RedactionResult)

    prompt_str = state.get("scrambler_prompt") or get_prompt("scrambler", version="latest")

    framework = state.get("framework", "HIPAA")
    categories = ALL_SENSITIVE_CATEGORIES.get(framework.upper(), ALL_SENSITIVE_CATEGORIES["HIPAA"])
    categories_str = "\n".join(f"- {cat}" for cat in categories)
    prompt_str += f"\n\nTARGET CATEGORIES ({framework}):\n{categories_str}"

    memories = state.get("scrambler_memories") or []
    if memories:
        memories_block = "\n".join(f"- {m}" for m in memories)
        prompt_str += (
            "\n\nLEARNINGS FROM PREVIOUS ITERATIONS:\n"
            "Use these insights to avoid repeating past mistakes.\n"
            f"{memories_block}"
        )

    prompt = ChatPromptTemplate.from_messages([
        ("system", prompt_str),
        ("user", "Please redact the following document:\n\n{original_document}"),
    ])

    chain = prompt | structured_llm

    doc = state.get("original_text", "")
    redacted_text = doc
    manifest: list[dict] = []

    try:
        if doc:
            result: RedactionResult = chain.invoke({"original_document": doc})
            redacted_text = result.redacted_text
            manifest = [m.model_dump() for m in result.manifest]
    except Exception as e:
        print(f"Error in Scrambler agent: {e}")

    return {
        "redacted_text": redacted_text,
        "redaction_manifest": manifest,
    }
