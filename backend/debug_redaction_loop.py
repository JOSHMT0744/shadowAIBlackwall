import asyncio
import os
import sys
from dotenv import load_dotenv
from pathlib import Path

# Add src to path
root_dir = Path(__file__).resolve().parent
sys.path.append(str(root_dir))

# Load environment variables
dotenv_path = root_dir / ".env"
load_dotenv(dotenv_path=dotenv_path)

from src.graph.flow import create_arl_workflow
from src.prompts.store import get_prompt

async def test_redaction_loop():
    print("STARTING local redaction loop test...")
    
    workflow = create_arl_workflow()
    
    test_text = """
    Patient: John Doe
    DOB: 01/01/1980
    Symptom: Severe chest pain and shortness of breath.
    Location: New York Presbytarian Hospital.
    Date: 2024-02-22
    """
    
    initial_state = {
        "original_text": test_text,
        "max_iterations": 3,
        "iteration": 0,
        "framework": "HIPAA",
        "redactor_prompt": get_prompt("scrambler"),
        "scraper_prompt": get_prompt("descrambler"),
        "converged": False,
        "redacted_text": None,
        "redaction_manifest": [],
        "scraper_findings": [],
        "ground_truth_phi": None,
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
        "messages": [],
    }
    
    print("PROCEEDING with workflow invocation...")
    try:
        # workflow.invoke is synchronous for LangGraph 
        result = workflow.invoke(initial_state)
        print("\nSUCCESS: Workflow complete!")
        print(f"Iterations: {result.get('iteration')}")
        print(f"Converged: {result.get('converged')}")
        print(f"Best Q Score: {result.get('best_q_score')}")
        print(f"Redacted Text Preview: {result.get('best_redacted_text', '')[:100]}...")
    except Exception as e:
        print(f"\nERROR: Workflow failed: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    asyncio.run(test_redaction_loop())
