from langchain_anthropic import ChatAnthropic
from langchain_core.prompts import ChatPromptTemplate
from pydantic import BaseModel, Field
from backend.src.graph.state import AgentEvolutionState
from backend.src.prompts.prompts import EVALUATOR_BASE_PROMPT

class EvaluatorOutput(BaseModel):
    guesses: dict[str, str] = Field(
        description="A dictionary mapping the names of the redacted fields to the guessed values."
    )

def evaluator_node(state: AgentEvolutionState) -> dict:
    """
    The Evaluator Agent node:
    Acts as the adversary aiming to reconstruct or guess the redacted data 
    from the obfuscated document.
    """
    llm = ChatAnthropic(model_name="claude-3-5-sonnet-20241022", temperature=0.7)
    structured_llm = llm.with_structured_output(EvaluatorOutput)
    
    prompt = ChatPromptTemplate.from_messages([
        ("system", EVALUATOR_BASE_PROMPT),
        ("user", "Here is the redacted document:\n{redacted_document}\n\nThe following types of information were redacted: {redacted_fields}. Please provide your best guesses for their original values.")
    ])
    
    chain = prompt | structured_llm
    
    redacted_fields_list = list(state.get("confidential_data_map", {}).keys())
    redacted_fields_str = ", ".join(redacted_fields_list) if redacted_fields_list else "Unknown"
    
    result = chain.invoke({
        "redacted_document": state.get("redacted_document", ""),
        "redacted_fields": redacted_fields_str
    })
    
    return {
        "evaluator_guesses": result.guesses
    }
