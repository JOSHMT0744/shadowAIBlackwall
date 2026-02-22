from langgraph.graph import StateGraph, END
from .state import RedactionState

from backend.src.agents.scrambler import scrambler_node
from backend.src.agents.descrambler import descrambler_node
from backend.src.agents.supervisor import supervisor_node

def create_arl_workflow() -> StateGraph:
    """
    Creates the LangGraph workflow for the Adversarial Reinforcement Learning obfuscator.
    It links the Scrambler, Descrambler, and Supervisor in a conversational loop.
    """
    workflow = StateGraph(RedactionState)
    
    # Define Nodes
    workflow.add_node("scrambler", scrambler_node)
    workflow.add_node("descrambler", descrambler_node)
    workflow.add_node("supervisor", supervisor_node)
    
    # Define Edges
    workflow.set_entry_point("scrambler")
    workflow.add_edge("scrambler", "descrambler")
    workflow.add_edge("descrambler", "supervisor")
    
    # Conditional Edges from Supervisor
    def should_continue(state: RedactionState):
        if state.get("converged", False):
            return END
        return "scrambler"
    
    workflow.add_conditional_edges("supervisor", should_continue)
    
    return workflow.compile()
