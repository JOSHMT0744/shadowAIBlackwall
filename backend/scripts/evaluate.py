import json
import sys
from pathlib import Path

# Allow running as script: python scripts/evaluate.py (backend root on path)
_backend_root = Path(__file__).resolve().parent.parent
if str(_backend_root) not in sys.path:
    sys.path.insert(0, str(_backend_root))

from src.graph.flow import create_arl_workflow
from src.memory.agent_memory import close_memory_store
from src.prompts.store import get_prompt

def load_data():
    data_path = Path(__file__).parent.parent / "src" / "data" / "synthetic" / "sample_01.json"
    with open(data_path, "r", encoding="utf-8") as f:
        return json.load(f)

def run_evaluation():
    print("Loading synthetic data...")
    data = load_data()
    original_text = data.get("text", "")
    
    print("\n--- Starting Evaluation Run ---")
    print(f"Original Text Length: {len(original_text)} chars")
    
    # Initialize LangGraph workflow
    workflow = create_arl_workflow()
    
    # Configure initial state based on RedactionState structure
    initial_state = {
        "original_text": original_text,
        "max_iterations": 3,
        "iteration": 0,
        "scrambler_prompt": get_prompt("scrambler"),
        "descrambler_prompt": get_prompt("descrambler"),
        "converged": False,
        "redacted_text": None,
        "redaction_manifest": [],
        "descrambler_findings": [],
        "ground_truth_phi": data.get("annotations", []),
        "privacy_score": None,
        "utility_score": None,
        "combined_score": None,
        "best_q_score": None,
        "best_redacted_text": None,
        "best_redaction_manifest": None,
        "supervisor_feedback": None,
        "scrambler_memories": None,
        "descrambler_memories": None,
        "prompt_history": None,
        "framework": "HIPAA",
        "messages": []
    }
    
    print("\nRunning ARL Workflow (this might take a minute)...")
    
    # Stream events and accumulate final state
    final_state = dict(initial_state)
    for event in workflow.stream(initial_state):
        for node_name, state_update in event.items():
            final_state.update(state_update)
            iteration = state_update.get("iteration", "N/A")
            print(f"\n[{node_name.upper()} Node Completed]")
            
            if node_name == "supervisor":
                p_score = state_update.get("privacy_score")
                u_score = state_update.get("utility_score")
                q_score = state_update.get("combined_score")
                feedback = state_update.get("supervisor_feedback", "")
                
                print(f"--- Iteration {iteration} Scores ---")
                print(f"Privacy (P): {p_score:.4f}" if p_score is not None else "Privacy (P): N/A")
                print(f"Utility (U): {u_score:.4f}" if u_score is not None else "Utility (U): N/A")
                print(f"Combined (Q): {q_score:.4f}" if q_score is not None else "Combined (Q): N/A")
                print(f"Supervisor Analysis:\n{feedback}")
                
            elif node_name == "scrambler":
                manifest = state_update.get("redaction_manifest", [])
                print(f"Redaction Manifest Entries: {len(manifest)}")
                
            elif node_name == "descrambler":
                findings = state_update.get("descrambler_findings", [])
                print(f"Descrambler Findings: {len(findings)}")

    print("\n--- Evaluation Run Finished ---")
    print("Check backend/src/prompts/history/ for prompt history.")
    # Output final redacted document (best by Q-score, or last redacted if no best)
    final_redacted = final_state.get("best_redacted_text") or final_state.get("redacted_text")
    if final_redacted:
        print("\n--- Final Redacted Document ---")
        print(final_redacted)
    else:
        print("\n(No redacted document produced.)")
    close_memory_store()

if __name__ == "__main__":
    run_evaluation()
