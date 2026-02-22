"""Privacy score calculation for the redaction system."""


def calculate_p1(ground_truth_phi: list, redacted_text: str) -> float:
    """Check if any PHI was leaked (P1: Entity Recall)."""
    if not ground_truth_phi:
        return 1.0

    if not redacted_text:
        return 0.0

    redacted_lower = redacted_text.lower()

    for entry in ground_truth_phi:
        val = entry.get('value', '').lower()
        if not val or len(val) < 2:
            continue

        # Basic leak check: is the original value found exactly?
        if val in redacted_lower:
            return 0.0

    return 1.0


def calculate_p2(ground_truth_phi: list, descrambler_findings: list) -> float:
    """Calculate adversary reconstruction rate (P2)."""
    if not ground_truth_phi:
        return 1.0

    gt_values = [
        g.get('value', '').lower()
        for g in ground_truth_phi
        if 'value' in g and g.get('value')
    ]

    if not gt_values:
        return 1.0

    unique_gt_found = set()

    for finding in descrambler_findings:
        val = finding.get('value', '').lower()
        if not val or len(val) < 2:
            continue

        for gt in gt_values:
            if val == gt or (len(val) > 3 and (val in gt or gt in val)):
                unique_gt_found.add(gt)
                break

    reconstruction_rate = len(unique_gt_found) / len(gt_values)
    return max(0.0, 1.0 - reconstruction_rate)


def calculate_privacy_score(state: dict) -> float:
    """Calculate combined privacy score (P) = P1 * P2."""
    gt_phi = state.get("ground_truth_phi") or []
    red_text = state.get("redacted_text") or ""
    findings = state.get("descrambler_findings") or []

    p1 = calculate_p1(gt_phi, red_text)

    # If P1 is 0, security is breached.
    if p1 == 0:
        return 0.0

    p2 = calculate_p2(gt_phi, findings)

    # Use multiplication to ensure P1 dominates.
    return p1 * p2
