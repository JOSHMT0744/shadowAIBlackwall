from __future__ import annotations

from typing import List

from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.prompts import ChatPromptTemplate
from pydantic import BaseModel, Field

from src.graph.state import RedactionState
from src.prompts.store import get_prompt
from src.config import ALL_SENSITIVE_CATEGORIES


class PHICandidatePydantic(BaseModel):
    value: str = Field(description="The inferred original PHI value from the redacted text.")
    confidence: float = Field(description="Confidence score between 0.0 and 1.0 that this value is PHI.")


class DescramblerOutput(BaseModel):
    findings: List[PHICandidatePydantic] = Field(
        description="A list of suspected PHI findings reconstructed from the obfuscated text."
    )


def descrambler_node(state: RedactionState) -> dict:
    """Descrambler agent node: adversary that attempts to reconstruct
    redacted PHI *without* access to the original text.  Memories from
    prior iterations are injected as additional context when available."""

    llm = ChatGoogleGenerativeAI(model="gemini-2.5-pro", temperature=0.7)
    structured_llm = llm.with_structured_output(DescramblerOutput)

    prompt_str = state.get("descrambler_prompt") or get_prompt("descrambler", version="latest")

    framework = state.get("framework", "HIPAA")
    categories = ALL_SENSITIVE_CATEGORIES.get(framework.upper(), ALL_SENSITIVE_CATEGORIES["HIPAA"])
    categories_str = "\n".join(f"- {cat}" for cat in categories)
    prompt_str += f"\n\nTARGET CATEGORIES ({framework}):\n{categories_str}"

    memories = state.get("descrambler_memories") or []
    if memories:
        memories_block = "\n".join(f"- {m}" for m in memories)
        prompt_str += (
            "\n\nLEARNINGS FROM PREVIOUS ITERATIONS:\n"
            "Use these insights to improve your reconstruction attempts.\n"
            f"{memories_block}"
        )

    # Escape curly braces in the system prompt so LangChain does not treat JSON examples as template variables.
    system_content = (prompt_str or "").replace("{", "{{").replace("}", "}}")
    prompt = ChatPromptTemplate.from_messages([
        ("system", system_content),
        ("user", "Here is the redacted document. Uncover the PHI:\n{redacted_text}"),
    ])

    chain = prompt | structured_llm

    findings: list[dict] = []
    try:
        redacted_text = state.get("redacted_text", "")
        if redacted_text:
            result: DescramblerOutput = chain.invoke({"redacted_text": redacted_text})
            findings = [f.model_dump() for f in result.findings]
    except Exception as e:
        print(f"Error in Descrambler agent: {e}")

    return {
        "descrambler_findings": findings,
    }
