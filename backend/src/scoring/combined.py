from .privacy import calculate_privacy_score
from .utility import calculate_utility_score

def calculate_q_score(state: dict, alpha: float = 0.7) -> tuple[float, float, float]:
    """
    Returns (P, U, Q) where Q = alpha * P + (1 - alpha) * U.
    alpha defaults to 0.7 to weigh heavily on Privacy.
    """
    p_score = calculate_privacy_score(state)
    u_score = calculate_utility_score(state)
    q_score = alpha * p_score + (1.0 - alpha) * u_score
    
    return p_score, u_score, q_score
