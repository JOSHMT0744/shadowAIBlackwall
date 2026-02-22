"""Utility score calculation for the redaction system."""

import math

from src.logger import get_logger

log = get_logger(__name__)

# Try importing ML libraries, fallback gracefully
try:
    from sentence_transformers import SentenceTransformer
    from sklearn.metrics.pairwise import cosine_similarity

    MODEL_AVAILABLE = True
    log.info("✅ UTILITY  sentence-transformers + sklearn available")
except ImportError:
    MODEL_AVAILABLE = False
    log.warning(
        "⚠️  UTILITY  sentence-transformers or sklearn not installed — "
        "semantic similarity will use fallback value of 0.8"
    )

_MODEL = None


def get_model():
    """Load (and cache) the SentenceTransformer embedding model."""
    global _MODEL
    if not MODEL_AVAILABLE:
        log.debug("🔢 U1  model unavailable — will return fallback")
        return None
    if _MODEL is None:
        log.info("🔢 U1  loading SentenceTransformer model 'all-MiniLM-L6-v2'…")
        try:
            import time

            t0 = time.perf_counter()
            _MODEL = SentenceTransformer("all-MiniLM-L6-v2")
            elapsed = time.perf_counter() - t0
            log.info("✅ U1  model loaded  elapsed=%.3fs", elapsed)
        except Exception as exc:
            log.error(
                "✖  U1  failed to load SentenceTransformer: %s",
                exc,
                exc_info=True,
            )
    return _MODEL


def calculate_u1(original_text: str, redacted_text: str) -> float:
    """Calculate semantic similarity (U1) between original and redacted text.

    Uses cosine similarity on SentenceTransformer embeddings.
    Falls back to 0.8 when the model is unavailable.
    """
    m = get_model()

    if not m:
        log.debug(
            "🔢 U1=0.80 (fallback)  model unavailable  orig_len=%d  red_len=%d",
            len(original_text) if original_text else 0,
            len(redacted_text) if redacted_text else 0,
        )
        return 0.8

    if not original_text or not redacted_text:
        log.warning(
            "⚠️  U1  empty text supplied  orig_empty=%s  red_empty=%s — returning 0.8",
            not bool(original_text),
            not bool(redacted_text),
        )
        return 0.8

    import time

    t0 = time.perf_counter()
    try:
        emb1 = m.encode([original_text])
        emb2 = m.encode([redacted_text])
        sim = cosine_similarity(emb1, emb2)[0][0]
        u1 = max(0.0, float(sim))
        elapsed = time.perf_counter() - t0

        log.debug(
            "🔢 U1=%.4f  cosine_sim=%.4f  orig_len=%d  red_len=%d  elapsed=%.3fs",
            u1,
            float(sim),
            len(original_text),
            len(redacted_text),
            elapsed,
        )

        if u1 < 0.5:
            log.warning(
                "🟡 U1=%.4f  LOW semantic similarity — redacted text may be "
                "semantically distant from original",
                u1,
            )
        elif u1 >= 0.9:
            log.debug("🟢 U1=%.4f  HIGH semantic similarity (≥0.90)", u1)

        return u1

    except Exception as exc:
        elapsed = time.perf_counter() - t0
        log.error(
            "✖  U1  embedding/similarity computation failed after %.3fs: %s",
            elapsed,
            exc,
            exc_info=True,
        )
        log.warning("⚠️  U1  returning fallback value 0.8")
        return 0.8


def calculate_u2_with_decay(
    original_text: str,
    redacted_text: str,
    ground_truth_phi: list,
    iteration: int,
) -> float:
    """Calculate over-redaction penalty with exponential decay (U2).

    Penalises removal of non-PHI tokens, with the penalty weight growing
    exponentially over iterations so early iterations are forgiven but
    later ones are held to a higher standard.
    """
    if not original_text or not redacted_text:
        log.warning(
            "⚠️  U2  empty text(s) — orig_empty=%s  red_empty=%s — returning 0.0",
            not bool(original_text),
            not bool(redacted_text),
        )
        return 0.0

    orig_words = set(original_text.lower().split())
    red_words = set(redacted_text.lower().split())

    phi_values: set[str] = set()
    if ground_truth_phi is not None:
        for entry in ground_truth_phi:
            val = entry.get("value", "").lower()
            if val:
                phi_values.update(val.split())

    # Non-PHI tokens in original
    non_phi_original = orig_words - phi_values

    log.debug(
        "🔢 U2  orig_tokens=%d  red_tokens=%d  phi_tokens=%d  non_phi_tokens=%d",
        len(orig_words),
        len(red_words),
        len(phi_values),
        len(non_phi_original),
    )

    if not non_phi_original:
        log.debug("🔢 U2=1.0  all original tokens are PHI — no over-redaction possible")
        return 1.0

    # Non-PHI tokens that were removed
    non_phi_removed = non_phi_original - red_words
    over_redaction_ratio = len(non_phi_removed) / len(non_phi_original)

    # Exponential decay penalty weight
    # iter=0 → weight≈0  |  iter=1 → weight≈0.39  |  iter=2 → weight≈0.63  |  iter=3 → weight≈0.78
    decay_lambda = 0.5
    penalty_weight = 1.0 - math.exp(-decay_lambda * iteration)

    u2 = max(0.0, min(1.0, 1.0 - (over_redaction_ratio * penalty_weight)))

    log.debug(
        "🔢 U2=%.4f  iter=%d  over_redaction_ratio=%.4f  penalty_weight=%.4f  "
        "non_phi_removed=%d/%d",
        u2,
        iteration,
        over_redaction_ratio,
        penalty_weight,
        len(non_phi_removed),
        len(non_phi_original),
    )

    if over_redaction_ratio >= 0.5 and penalty_weight > 0.3:
        log.warning(
            "🟡 U2=%.4f  HIGH over-redaction  %.1f%% of non-PHI tokens removed  "
            "(iter=%d  penalty_weight=%.2f)",
            u2,
            over_redaction_ratio * 100,
            iteration,
            penalty_weight,
        )
    elif over_redaction_ratio >= 0.2:
        log.debug(
            "🟠 U2=%.4f  MODERATE over-redaction  %.1f%% of non-PHI tokens removed",
            u2,
            over_redaction_ratio * 100,
        )
    else:
        log.debug(
            "🟢 U2=%.4f  low over-redaction  %.1f%% of non-PHI tokens removed",
            u2,
            over_redaction_ratio * 100,
        )

    return u2


def calculate_utility_score(state: dict) -> float:
    """Calculate combined utility score (U) = 0.5*U1 + 0.5*U2.

    U1: semantic similarity between original and redacted text.
    U2: over-redaction penalty (non-PHI tokens preserved), decaying with iteration.
    """
    orig = state.get("original_text", "")
    red = state.get("redacted_text", "")
    gt = state.get("ground_truth_phi", [])
    iteration = state.get("iteration", 0)

    log.info(
        "🔢 UTILITY SCORE  iter=%d  orig_len=%d  red_len=%d  gt_phi=%d",
        iteration,
        len(orig) if orig else 0,
        len(red) if red else 0,
        len(gt) if gt else 0,
    )

    if not red:
        log.warning("⚠️  UTILITY=0.0  redacted text is empty")
        return 0.0

    u1 = calculate_u1(orig, red)
    u2 = calculate_u2_with_decay(orig, red, gt, iteration)

    utility = 0.5 * u1 + 0.5 * u2

    log.info(
        "🔢 UTILITY RESULT  iter=%d  U1=%.4f  U2=%.4f  U=%.4f",
        iteration,
        u1,
        u2,
        utility,
    )

    if utility >= 0.85:
        log.info("🟢 UTILITY EXCELLENT  U=%.4f (≥0.85)", utility)
    elif utility >= 0.65:
        log.info("🟡 UTILITY GOOD       U=%.4f (≥0.65)", utility)
    elif utility >= 0.45:
        log.warning("🟠 UTILITY MODERATE  U=%.4f (≥0.45)", utility)
    else:
        log.warning(
            "🔴 UTILITY POOR      U=%.4f (<0.45) — over-redaction or semantic drift",
            utility,
        )

    return utility
