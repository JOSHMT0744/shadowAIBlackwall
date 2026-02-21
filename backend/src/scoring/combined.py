"""Combined score calculation for privacy and utility."""
from .privacy import calculate_privacy_score
from .utility import calculate_utility_score


def calculate_q_score(state: dict, alpha: float = 0.7) -> tuple[float, float, float]:
    """Calculate combined Q score: Q = alpha * P + (1 - alpha) * U."""
    p_score = calculate_privacy_score(state)
    u_score = calculate_utility_score(state)

    if p_score == 0:
        return p_score, u_score, 0.0

    return p_score, u_score, alpha * p_score + (1.0 - alpha) * u_score
