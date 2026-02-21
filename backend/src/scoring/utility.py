import math

# Try importing ML libraries, fallback gracefully if not installed yet
try:
    from sentence_transformers import SentenceTransformer
    from sklearn.metrics.pairwise import cosine_similarity
    MODEL_AVAILABLE = True
except ImportError:
    MODEL_AVAILABLE = False

_model = None

def get_model():
    global _model
    if not MODEL_AVAILABLE:
        return None
    if _model is None:
        try:
            _model = SentenceTransformer('all-MiniLM-L6-v2')
        except Exception as e:
            print(f"Failed to load embedding model: {e}")
    return _model

def calculate_u1(original_text: str, redacted_text: str) -> float:
    """
    U1: Semantic Preservation.
    Cosine similarity of sentence embeddings.
    """
    m = get_model()
    if not m or not original_text or not redacted_text:
        return 0.8  # Fallback dummy score
        
    try:
        emb1 = m.encode([original_text])
        emb2 = m.encode([redacted_text])
        sim = cosine_similarity(emb1, emb2)[0][0]
        return max(0.0, float(sim))
    except Exception:
        return 0.8

def calculate_u2(original_text: str, redacted_text: str) -> float:
    """
    U2: Over-Redaction Penalty.
    Heuristic: compares length of words (less PHI lengths).
    """
    orig_len = len(original_text.split())
    red_len = len(redacted_text.split())
    
    if orig_len == 0:
        return 1.0
        
    # If redacted is significantly shorter, penalize
    ratio = red_len / orig_len
    # Assuming at most 20% of text is PHI.
    if ratio >= 0.8:
        return 1.0
    
    return max(0.0, min(1.0, ratio / 0.8))

def calculate_utility_score(state: dict) -> float:
    """
    Combined Utility (U) = 0.5 * U1 + 0.5 * U2
    """
    orig = state.get("original_text", "")
    red = state.get("redacted_text", "")
    
    if not red:
        return 0.0
        
    u1 = calculate_u1(orig, red)
    u2 = calculate_u2(orig, red)
    
    return 0.5 * u1 + 0.5 * u2
