def calculate_p1(ground_truth_phi: list, redaction_manifest: list) -> float:
    """
    P1: Entity Recall (ground truth based).
    How effectively the scrambler removed known PHI.
    MVP calculation: ratio of manifest items to ground truth items.
    """
    if not ground_truth_phi:
        return 1.0
    
    # For MVP, assume each manifest entry roughly correlates to a discovered entity.
    # In a full implementation, this would do character-level span overlap.
    recall = len(redaction_manifest) / len(ground_truth_phi)
    return min(1.0, max(0.0, recall))

def calculate_p2(ground_truth_phi: list, descrambler_findings: list) -> float:
    """
    P2: Adversary Reconstruction Rate.
    How much PHI the descrambler could infer.
    Matches the findings' values against ground truth values.
    """
    if not ground_truth_phi:
        return 1.0
        
    gt_values = [g.get('value', '').lower() for g in ground_truth_phi if 'value' in g]
    
    matched = 0
    for finding in descrambler_findings:
        val = finding.get('value', '').lower()
        if val in gt_values or any(val in gt or gt in val for gt in gt_values if len(gt) > 3):
            matched += 1
            
    reconstruction_rate = matched / len(ground_truth_phi)
    return max(0.0, 1.0 - reconstruction_rate)

def calculate_privacy_score(state: dict) -> float:
    """
    Combined Privacy (P) = 0.5 * P1 + 0.5 * P2
    """
    gt_phi = state.get("ground_truth_phi", []) # This must be injected into state for eval
    manifest = state.get("redaction_manifest", [])
    findings = state.get("descrambler_findings", [])
    
    p1 = calculate_p1(gt_phi, manifest)
    p2 = calculate_p2(gt_phi, findings)
    
    return 0.5 * p1 + 0.5 * p2
