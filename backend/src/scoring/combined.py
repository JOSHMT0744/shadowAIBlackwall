"""Combined score calculation for privacy and utility."""

from src.logger import get_logger

from .privacy import calculate_privacy_score
from .utility import calculate_utility_score

log = get_logger(__name__)


def calculate_q_score(state: dict, alpha: float = 0.7) -> tuple[float, float, float]:
    """Calculate combined Q score: Q = alpha * P + (1 - alpha) * U.

    Parameters
    ----------
    state:
        The current RedactionState dict.
    alpha:
        Weighting factor for privacy (default 0.7 → privacy-dominant).
        Utility weight = 1 - alpha.

    Returns
    -------
    (p_score, u_score, q_score)
    """
    iteration = state.get("iteration", 0)

    log.info(
        "📐 Q-SCORE  iter=%d  alpha=%.2f  (privacy_weight=%.0f%%  utility_weight=%.0f%%)",
        iteration,
        alpha,
        alpha * 100,
        (1.0 - alpha) * 100,
    )

    # ── Privacy ──────────────────────────────────────────────────────────────
    log.debug("📐 Q-SCORE  computing privacy component…")
    p_score = calculate_privacy_score(state)

    # ── Short-circuit: catastrophic privacy failure ──────────────────────────
    if p_score == 0:
        log.warning(
            "🔴 Q-SCORE=0.0  iter=%d  privacy catastrophic failure (P=0.0) — "
            "skipping utility calculation and forcing Q=0",
            iteration,
        )
        # Still compute utility for observability but do not include it in Q
        u_score = calculate_utility_score(state)
        log.info(
            "📐 Q-SCORE RESULT  iter=%d  P=%.4f  U=%.4f  Q=0.0000  "
            "(forced zero — privacy breach)",
            iteration,
            p_score,
            u_score,
        )
        return p_score, u_score, 0.0

    # ── Utility ───────────────────────────────────────────────────────────────
    log.debug("📐 Q-SCORE  computing utility component…")
    u_score = calculate_utility_score(state)

    # ── Weighted combination ──────────────────────────────────────────────────
    q_score = alpha * p_score + (1.0 - alpha) * u_score

    log.info(
        "📐 Q-SCORE RESULT  iter=%d  P=%.4f×%.2f=%.4f  +  U=%.4f×%.2f=%.4f  →  Q=%.4f",
        iteration,
        p_score,
        alpha,
        alpha * p_score,
        u_score,
        1.0 - alpha,
        (1.0 - alpha) * u_score,
        q_score,
    )

    # ── Quality tier logging ──────────────────────────────────────────────────
    if q_score >= 0.95:
        log.info(
            "🏆 Q-SCORE TIER  EXCELLENT  Q=%.4f (≥0.95) — convergence threshold met",
            q_score,
        )
    elif q_score >= 0.80:
        log.info("🟢 Q-SCORE TIER  GOOD       Q=%.4f (≥0.80)", q_score)
    elif q_score >= 0.60:
        log.info("🟡 Q-SCORE TIER  FAIR       Q=%.4f (≥0.60)", q_score)
    elif q_score >= 0.40:
        log.warning("🟠 Q-SCORE TIER  POOR       Q=%.4f (≥0.40)", q_score)
    else:
        log.warning(
            "🔴 Q-SCORE TIER  CRITICAL   Q=%.4f (<0.40) — significant redaction failure",
            q_score,
        )

    # ── Balance check ─────────────────────────────────────────────────────────
    p_contribution = alpha * p_score
    u_contribution = (1.0 - alpha) * u_score
    if p_score < 0.5 and u_score >= 0.8:
        log.warning(
            "⚖️  IMBALANCE  high utility (U=%.4f) but low privacy (P=%.4f) — "
            "redaction is too weak",
            u_score,
            p_score,
        )
    elif p_score >= 0.9 and u_score < 0.4:
        log.warning(
            "⚖️  IMBALANCE  high privacy (P=%.4f) but low utility (U=%.4f) — "
            "possible over-redaction",
            p_score,
            u_score,
        )
    else:
        log.debug(
            "⚖️  BALANCE  P_contrib=%.4f  U_contrib=%.4f  ratio=%.2f",
            p_contribution,
            u_contribution,
            p_contribution / u_contribution if u_contribution > 0 else float("inf"),
        )

    return p_score, u_score, q_score
