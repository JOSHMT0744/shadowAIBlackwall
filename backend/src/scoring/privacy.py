"""Privacy score calculation for the redaction system."""

from src.logger import get_logger

log = get_logger(__name__)


def calculate_p1(ground_truth_phi: list, redacted_text: str) -> float:
    """Check if any PHI was leaked (P1: Entity Recall).

    Returns 0.0 immediately if any ground-truth PHI value is found
    verbatim in the redacted text, otherwise 1.0.
    """
    if not ground_truth_phi:
        log.debug("🔒 P1  no ground-truth PHI provided — returning 1.0 (vacuous pass)")
        return 1.0

    if not redacted_text:
        log.warning("⚠️  P1  redacted_text is empty — returning 0.0")
        return 0.0

    redacted_lower = redacted_text.lower()
    checked = 0
    leaked: list[str] = []

    for entry in ground_truth_phi:
        val = entry.get("value", "").lower()
        if not val or len(val) < 2:
            continue
        checked += 1
        if val in redacted_lower:
            leaked.append(val)

    log.debug(
        "🔒 P1  checked=%d  leaked=%d  values=%s",
        checked,
        len(leaked),
        [v[:40] for v in leaked[:5]],
    )

    if leaked:
        log.warning(
            "🔴 P1=0.0  DIRECT LEAK DETECTED  %d PHI value(s) found verbatim in redacted text: %s",
            len(leaked),
            [v[:40] for v in leaked[:5]],
        )
        return 0.0

    log.debug("🟢 P1=1.0  no direct PHI leakage detected  (checked %d values)", checked)
    return 1.0


def calculate_p2(ground_truth_phi: list, scraper_findings: list) -> float:
    """Calculate adversary reconstruction rate (P2).

    Measures how many ground-truth PHI values the descrambler was able to
    reconstruct.  Returns (1 - reconstruction_rate) so higher is better.
    """
    if not ground_truth_phi:
        log.debug("🔒 P2  no ground-truth PHI — returning 1.0 (vacuous pass)")
        return 1.0

    gt_values = [
        g.get("value", "").lower()
        for g in ground_truth_phi
        if "value" in g and g.get("value")
    ]

    if not gt_values:
        log.debug("🔒 P2  no usable GT values — returning 1.0")
        return 1.0

    log.debug(
        "🔒 P2  gt_values=%d  scraper_findings=%d",
        len(gt_values),
        len(scraper_findings),
    )

    unique_gt_found: set[str] = set()
    match_details: list[tuple[str, str]] = []  # (finding_value, matched_gt)

    for finding in scraper_findings:
        val = finding.get("value", "").lower()
        if not val or len(val) < 2:
            continue

        for gt in gt_values:
            if val == gt or (len(val) > 3 and (val in gt or gt in val)):
                unique_gt_found.add(gt)
                match_details.append((val, gt))
                break

    reconstruction_rate = len(unique_gt_found) / len(gt_values)
    p2 = max(0.0, 1.0 - reconstruction_rate)

    log.debug(
        "🔒 P2=%.4f  reconstruction_rate=%.4f  "
        "gt_reconstructed=%d/%d  matched_pairs=%s",
        p2,
        reconstruction_rate,
        len(unique_gt_found),
        len(gt_values),
        [(f[:20], g[:20]) for f, g in match_details[:5]],
    )

    if reconstruction_rate >= 0.7:
        log.warning(
            "🔴 P2=%.4f  HIGH RECONSTRUCTION RATE %.1f%%  "
            "descrambler recovered %d/%d GT PHI values",
            p2,
            reconstruction_rate * 100,
            len(unique_gt_found),
            len(gt_values),
        )
    elif reconstruction_rate >= 0.3:
        log.warning(
            "🟡 P2=%.4f  MODERATE RECONSTRUCTION RATE %.1f%%  "
            "descrambler recovered %d/%d GT PHI values",
            p2,
            reconstruction_rate * 100,
            len(unique_gt_found),
            len(gt_values),
        )
    else:
        log.debug(
            "🟢 P2=%.4f  low reconstruction rate %.1f%%  "
            "descrambler recovered %d/%d GT PHI values",
            p2,
            reconstruction_rate * 100,
            len(unique_gt_found),
            len(gt_values),
        )

    return p2


def calculate_privacy_score(state: dict) -> float:
    """Calculate combined privacy score (P) = P1 * P2.

    P1: binary leak check — is any raw PHI still present in the redacted text?
    P2: adversarial reconstruction resistance — how much can the descrambler recover?

    If P1 == 0, the redaction has catastrophically failed and P is forced to 0.
    """
    gt_phi = state.get("ground_truth_phi") or []
    red_text = state.get("redacted_text", "")
    findings = state.get("scraper_findings", [])
    iteration = state.get("iteration", 0)

    log.info(
        "🔒 PRIVACY SCORE  iter=%d  gt_phi=%d  redacted_len=%d  findings=%d",
        iteration,
        len(gt_phi) if gt_phi else 0,
        len(red_text) if red_text else 0,
        len(findings) if findings else 0,
    )

    p1 = calculate_p1(gt_phi, red_text)

    if p1 == 0:
        log.warning(
            "🔴 PRIVACY=0.0  P1 failed (direct PHI leak) — skipping P2 calculation"
        )
        return 0.0

    p2 = calculate_p2(gt_phi, findings)

    privacy = p1 * p2

    log.info(
        "🔒 PRIVACY RESULT  iter=%d  P1=%.4f  P2=%.4f  P=%.4f",
        iteration,
        p1,
        p2,
        privacy,
    )

    if privacy >= 0.9:
        log.info("🟢 PRIVACY EXCELLENT  P=%.4f (≥0.90)", privacy)
    elif privacy >= 0.7:
        log.info("🟡 PRIVACY GOOD       P=%.4f (≥0.70)", privacy)
    elif privacy >= 0.5:
        log.warning("🟠 PRIVACY MODERATE  P=%.4f (≥0.50)", privacy)
    else:
        log.warning("🔴 PRIVACY POOR      P=%.4f (<0.50)", privacy)

    return privacy
