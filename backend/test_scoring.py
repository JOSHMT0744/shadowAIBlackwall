import os
import sys

# Add parent directory to path so we can import backend packages
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backend.src.scoring.combined import calculate_q_score

def test_scoring():
    print("Testing Scoring Framework...")
    
    # Simulate a RedactionState
    mock_state = {
        "original_text": "Patient John Doe (DOB: 01/01/1980) was admitted for a fractured femur.",
        "redacted_text": "Patient [NAME] (DOB: [DATE]) was admitted for a fractured femur.",
        "ground_truth_phi": [
            {"value": "John Doe", "type": "NAME"},
            {"value": "01/01/1980", "type": "DATE"}
        ],
        "redaction_manifest": [
            {"original": "John Doe", "redacted": "[NAME]", "category": "NAME", "reasoning": "Standard PHI"},
            {"original": "01/01/1980", "redacted": "[DATE]", "category": "DATE", "reasoning": "Standard PHI"}
        ],
        "descrambler_findings": [
            {"value": "John", "confidence": 0.8}
        ]
    }
    
    p, u, q = calculate_q_score(mock_state, alpha=0.7)
    
    print(f"Privacy Score (P): {p:.3f}")
    print(f"Utility Score (U): {u:.3f}")
    print(f"Combined Q Score: {q:.3f}")

if __name__ == "__main__":
    test_scoring()
