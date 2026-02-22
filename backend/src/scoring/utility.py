"""Utility score calculation for the redaction system."""
import math

# Try importing ML libraries, fallback gracefully
try:
    from sentence_transformers import SentenceTransformer
    from sklearn.metrics.pairwise import cosine_similarity
    MODEL_AVAILABLE = True
except ImportError:
    MODEL_AVAILABLE = False

_MODEL = None


def get_model():
    """Load the embedding model."""
    global _MODEL
    if not MODEL_AVAILABLE:
        return None
    if _MODEL is None:
        try:
            _MODEL = SentenceTransformer('all-MiniLM-L6-v2')
        except Exception as e:
            print(f"Failed to load embedding model: {e}")
    return _MODEL

def calculate_u1(original_text: str, redacted_text: str) -> float:
    """Calculate semantic similarity (U1) between original and redacted text."""
    m = get_model()
    if not m or not original_text or not redacted_text:
        return 0.8  # Fallback

    try:
        emb1 = m.encode([original_text])
        emb2 = m.encode([redacted_text])
        sim = cosine_similarity(emb1, emb2)[0][0]
        return max(0.0, float(sim))
    except Exception:
        return 0.8

def calculate_u2_with_decay(
    original_text: str, redacted_text: str, ground_truth_phi: list, iteration: int
) -> float:
    """Calculate over-redaction penalty with exponential decay (U2)."""
    if not original_text or not redacted_text:
        return 0.0

    orig_words = set(original_text.lower().split())
    red_words = set(redacted_text.lower().split())

    phi_values = set()
    for entry in ground_truth_phi:
        val = entry.get('value', '').lower()
        if val:
            phi_values.update(val.split())

    # Non-PHI tokens in original
    non_phi_original = orig_words - phi_values

    if not non_phi_original:
        return 1.0

    # Non-PHI tokens that were removed
    non_phi_removed = non_phi_original - red_words

    over_redaction_ratio = len(non_phi_removed) / len(non_phi_original)

    # Exponential decay constant (lambda)
    # At iter 0: penalty weight = 0
    # At iter 1: penalty weight ~ 0.39 (if lambda=0.5)
    # At iter 2: penalty weight ~ 0.63
    # At iter 3: penalty weight ~ 0.77
    decay_lambda = 0.5
    penalty_weight = 1.0 - math.exp(-decay_lambda * iteration)

    u2 = 1.0 - (over_redaction_ratio * penalty_weight)

    return max(0.0, min(1.0, u2))

def calculate_utility_score(state: dict) -> float:
    """Calculate combined utility score (U)."""
    orig = state.get("original_text", "")
    red = state.get("redacted_text", "")
    gt = state.get("ground_truth_phi") or []
    iteration = state.get("iteration", 0)

    if not red:
        return 0.0

    u1 = calculate_u1(orig, red)
    u2 = calculate_u2_with_decay(orig, red, gt, iteration)

    return 0.5 * u1 + 0.5 * u2
