import os
import sys
from dotenv import load_dotenv

# Add parent directory to path so we can import backend packages
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backend.src.agents.redactor import redactor_node

def test_redactor():
    load_dotenv()
    
    if not os.environ.get("ANTHROPIC_API_KEY"):
        print("Please set ANTHROPIC_API_KEY in your .env file or environment.")
        return
        
    sample_document = """
    CONFIDENTIAL MEMO - DO NOT DISTRIBUTE
    
    To: John Doe, CEO of Acme Corp
    From: Jane Smith, VP of Engineering
    Date: October 24, 2024
    
    Subject: Project Phoenix Acquisition Details
    
    John,
    
    I've reviewed the technical DD for the acquisition of StartupXYZ. Their core algorithm (codenamed 'Quantum Leap') relies heavily on the AWS infrastructure managed by their lead DevOps engineer, Michael Chang (SSN: 000-11-2222). 
    
    We need to secure the transfer of their primary database cluster located at IP 192.168.1.100 before the public announcement on November 15th, 2024. The agreed purchase price is $45M USD, pending board approval.
    
    Regards,
    Jane
    """
    
    print("--- ORIGINAL DOCUMENT ---")
    print(sample_document)
    print("\n--- RUNNING REDACTOR AGENT ---")
    
    # Simulate LangGraph State
    state = {
        "original_document": sample_document,
        "confidential_data_map": {}, 
        "redacted_document": "",
        "evaluator_guesses": {},
        "redactor_score": 0.0,
        "evaluator_score": 0.0,
        "messages": []
    }
    
    result_state = redactor_node(state)
    
    print("\n--- REDACTED DOCUMENT ALONE ---")
    print(result_state["redacted_document"])

if __name__ == "__main__":
    test_redactor()
