from langgraph.graph import StateGraph, END
from .state import RedactionState

from src.agents.scrambler import redactor_node
from src.agents.descrambler import scraper_node
from src.agents.supervisor import supervisor_node

def create_arl_workflow() -> StateGraph:
    """
    Creates the LangGraph workflow for the Adversarial Reinforcement Learning obfuscator.
    It links the Scrambler, Descrambler, and Supervisor in a conversational loop.
    """
    workflow = StateGraph(RedactionState)
    
    # Define Nodes
    workflow.add_node("redactor", redactor_node)
    workflow.add_node("scraper", scraper_node)
    workflow.add_node("supervisor", supervisor_node)
    
    # Define Edges
    workflow.set_entry_point("redactor")
    workflow.add_edge("redactor", "scraper")
    workflow.add_edge("scraper", "supervisor")
    
    # Conditional Edges from Supervisor
    def should_continue(state: RedactionState):
        if state.get("converged", False):
            return END
        return "redactor"
    
    workflow.add_conditional_edges("supervisor", should_continue)
    return workflow.compile()
