import math
from backend.src.scoring.privacy import calculate_privacy_score
from backend.src.scoring.utility import calculate_utility_score
from backend.src.scoring.combined import calculate_q_score

def test_leak_penalty():
    print("\n--- Testing Leak Penalty (Instant 0) ---")
    state = {
        "original_text": "Patient John Doe visited on 2023-01-01.",
        "redacted_text": "Patient John Doe visited on [DATE].",
        "ground_truth_phi": [{"value": "John Doe", "category": "NAME"}],
        "descrambler_findings": [],
        "iteration": 1
    }
    p, u, q = calculate_q_score(state)
    print(f"Privacy Score (P): {p}")
    print(f"Combined Score (Q): {q}")
    assert q == 0.0, "Q-Score should be 0 if 'John Doe' is leaked!"
    print("Test Passed: Leak detected and penalised with instant 0.")

def test_over_redaction_decay():
    print("\n--- Testing Over-Redaction Decay ---")
    original = "The quick brown fox jumps over the lazy dog."
    redacted = "The [ANIMAL] [COLOR] [ANIMAL] jumps over the [ADJECTIVE] [ANIMAL]."
    # Assume everything except 'jumps over' is redacted
    gt_phi = [] # No sensitive data in this example to isolate over-redaction
    
    for i in range(4):
        state = {
            "original_text": original,
            "redacted_text": redacted,
            "ground_truth_phi": gt_phi,
            "descrambler_findings": [],
            "iteration": i
        }
        u = calculate_utility_score(state)
        print(f"Iteration {i} Utility: {u:.4f}")

if __name__ == "__main__":
    test_leak_penalty()
    test_over_redaction_decay()
