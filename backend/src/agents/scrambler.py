"""Scrambler agent implementation for document obfuscation."""
import os
from typing import List

from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.prompts import ChatPromptTemplate
from pydantic import BaseModel, Field

from backend.src.graph.state import RedactionState
from backend.src.prompts.store import get_prompt
from backend.src.config import ALL_SENSITIVE_CATEGORIES


class RedactionEntryPydantic(BaseModel):
    """Pydantic model for a single redaction entry."""
    original: str = Field(description="The original sensitive text.")
    redacted: str = Field(
        description="The obfuscated/surrogate text used as a replacement."
    )
    category: str = Field(
        description="The HIPAA category (e.g. NAME, DATE, SSN)."
    )
    reasoning: str = Field(description="Why this substitution was chosen.")


class RedactionResult(BaseModel):
    """Output model for scrambler redaction results."""
    redacted_text: str = Field(
        description="The finalized obfuscated document with realistic fake substitutions."
    )
    manifest: List[RedactionEntryPydantic] = Field(
        description="List of all redactions made to the text."
    )


def scrambler_node(state: RedactionState) -> dict:
    """Scrambler agent node for document obfuscation."""
    # Initialize the LLM with 2.5 Pro
    llm = ChatGoogleGenerativeAI(model="gemini-2.5-pro", temperature=0.0)

    # Bind structured output
    structured_llm = llm.with_structured_output(RedactionResult)

    # Get prompt text
    prompt_str = state.get("scrambler_prompt")
    if not prompt_str:
        prompt_str = get_prompt("scrambler", version="latest")

    framework = state.get("framework", "HIPAA")
    categories = ALL_SENSITIVE_CATEGORIES.get(
        framework.upper(), ALL_SENSITIVE_CATEGORIES["HIPAA"]
    )
    categories_str = "\n".join(f"- {cat}" for cat in categories)

    prompt_str += f"\n\nTARGET CATEGORIES ({framework}):\n{categories_str}"

    prompt = ChatPromptTemplate.from_messages([
        ("system", prompt_str),
        ("user", "Please redact the following document:\n\n{original_document}"),
    ])

    chain = prompt | structured_llm

    # Execute chain
    doc = state.get("original_text", "")

    redacted_text = doc
    manifest = []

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
