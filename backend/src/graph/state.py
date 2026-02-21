from typing import TypedDict, Annotated, Sequence
import operator
from langchain_core.messages import BaseMessage

class AgentEvolutionState(TypedDict):
    """
    The state structure passed between agents in the LangGraph workflow.
    """
    original_document: str
    confidential_data_map: dict
    
    redacted_document: str
    evaluator_guesses: dict
    
    redactor_score: float
    evaluator_score: float
    
    # We use operators.add to append messages to the list instead of overwriting
    messages: Annotated[Sequence[BaseMessage], operator.add]
