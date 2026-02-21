import os
from langchain_anthropic import ChatAnthropic
from backend.src.graph.state import AgentEvolutionState
from pydantic import BaseModel, Field
from backend.src.prompts.redactor_prompt import get_redactor_prompt_template

class RedactionResult(BaseModel):
    reasoning: str = Field(description="Explanation of what was obfuscated and why.")
    redacted_text: str = Field(description="The finalized obfuscated document with realistic fake substitutions.")

def redactor_node(state: AgentEvolutionState) -> dict:
    """
    The Redactor Agent node: 
    Responsible for obfuscating sensitive information in the document 
    while preserving its semantic meaning.
    """
    # Initialize the LLM
    llm = ChatAnthropic(model_name="claude-3-5-sonnet-20241022", temperature=0.0)
    
    # Bind structured output
    structured_llm = llm.with_structured_output(RedactionResult)
    
    # Get prompt and chain
    prompt = get_redactor_prompt_template()
    chain = prompt | structured_llm
    
    # Execute chain
    doc = state.get("original_document", "")
    
    # Default fallback in case of errors
    redacted_document = doc
    try:
        if doc:
            result: RedactionResult = chain.invoke({"original_document": doc})
            redacted_document = result.redacted_text
            # Optionally, we might want to log or pass on the reasoning. 
            # For now, we only update the required state field.
    except Exception as e:
        print(f"Error in Redactor agent: {e}")
    
    return {
        "redacted_document": redacted_document
    }
