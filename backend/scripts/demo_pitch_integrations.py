import json
import hashlib
import time
import random
from datetime import datetime, timezone

# ==========================================
# 1. SOLANA INTEGRATION: Immutable Audit
# ==========================================
class SolanaAuditLogger:
    """
    Simulates writing a Proof of Redaction (PoR) hash to a Solana smart contract.
    Solana's high-performance capability means we can log every single document
    with negligible fees.
    """
    def __init__(self):
        # Mock Solana RPC endpoint interaction
        self.network = "devnet"
        self.program_id = "SHDW_Aud1t_Log_V1xxxx..."

    def create_proof_hash(self, original_text: str, redacted_text: str, manifest: list, p_score: float) -> str:
        """Create a cryptographically secure hash representing the entire redaction event."""
        payload = json.dumps({
            "original_len": len(original_text), # Never hash the actual PHI
            "redacted_text": redacted_text,
            "manifest_keys": [m.get("type", "UNKNOWN") for m in manifest],
            "privacy_score": p_score,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }, sort_keys=True).encode('utf-8')
        
        return hashlib.sha256(payload).hexdigest()

    def write_to_chain(self, por_hash: str) -> str:
        """Simulate recording the transaction on the Solana blockchain."""
        print(f"\n[Solana RPC] Initiating transaction to {self.program_id}...")
        time.sleep(0.5) # Simulate network latency
        
        # Generate a fake Solana transaction signature
        tx_sig = hashlib.sha512(f"{por_hash}{time.time()}".encode()).hexdigest()[:88]
        
        print(f"[Solana RPC] [SUCCESS] Transaction Confirmed.")
        print(f"             PoR Hash: {por_hash[:16]}...{por_hash[-16:]}")
        print(f"             Tx Signature: {tx_sig}")
        print(f"             Fee Paid: 0.000005 SOL (~$0.0008)")
        return tx_sig

# ==========================================
# 2. PAID.AI INTEGRATION: Outcome Billing
# ==========================================
class PaidAIBilling:
    """
    Simulates outcome-based monetization. Instead of billing per token, 
    we bill per successful PHI redaction, proving margin and ROI to the customer.
    """
    def __init__(self):
        # AI cost parameters (Gemini 2.5 Pro approximations)
        self.cost_per_1k_input = 0.00125
        self.cost_per_1k_output = 0.00375
        
        # Customer Value Pricing
        self.price_per_doc_base = 0.05
        self.price_per_phi_blocked = 0.25 # High value for stopping a leak

    def process_billing_event(self, doc_id: str, input_tokens: int, output_tokens: int, phi_blocked_count: int, p_score: float):
        """Calculate margin and submit the invoice event to Paid.ai."""
        print(f"\n[Paid.ai] Processing outcome-based billing for {doc_id}...")
        time.sleep(0.3)
        
        # Only charge a premium if the privacy score is perfect
        if p_score < 1.0:
            print(f"[Paid.ai] Warning: Privacy score {p_score} < 1.0. Deducting SLA penalty.")
            phi_blocked_count = 0 # No premium if we leaked

        # 1. Calculate our raw AI inference cost
        raw_cost = (input_tokens / 1000 * self.cost_per_1k_input) + (output_tokens / 1000 * self.cost_per_1k_output)
        
        # 2. Calculate customer invoice (Value-based)
        client_charge = self.price_per_doc_base + (phi_blocked_count * self.price_per_phi_blocked)
        
        # 3. Calculate Margin
        gross_margin = client_charge - raw_cost
        margin_pct = (gross_margin / client_charge) * 100 if client_charge > 0 else 0

        print(f"   -> Tokens Used: {input_tokens} In / {output_tokens} Out")
        print(f"   -> Raw Inference Cost: ${raw_cost:.5f}")
        print(f"   -> Value Billed (Paid.ai): ${client_charge:.2f} ({phi_blocked_count} PHI secured)")
        print(f"   -> Gross Margin: ${gross_margin:.5f} ({margin_pct:.1f}%)")
        
        if phi_blocked_count > 0:
            print(f"[Paid.ai] [SUCCESS] Invoiced. Customer saved an estimated ${phi_blocked_count * 150} in potential breach fines.")

# ==========================================
# 3. MIRO INTEGRATION: Visual Agent UI
# ==========================================
class MiroAgentVisualizer:
    """
    Simulates pushing our LangGraph state out to a Miro Board, 
    turning the developer engine into a live, visual Mission Control for compliance officers.
    """
    def __init__(self, board_id: str):
        self.board_id = board_id

    def generate_board_widgets(self, doc_id: str, scrambler_iterations: int, p_score: float, u_score: float) -> str:
        """Create JSON payload matching Miro's API to draw the flowchart on the whiteboard."""
        print(f"\n[Miro API] Syncing LangGraph agent state to visual workspace (Board: {self.board_id})...")
        time.sleep(0.4)
        
        # Simulate Miro App Widget generation
        widgets = []
        
        # Node 1: Input
        widgets.append({"type": "shape", "content": f"Doc: {doc_id}", "x": 0, "y": 0, "style": {"backgroundColor": "#e0f7fa"}})
        
        # Node 2: Scrambler
        widgets.append({"type": "shape", "content": f"Scrambler\n(Iter: {scrambler_iterations})", "x": 200, "y": 0, "style": {"backgroundColor": "#fff9c4"}})
        
        # Node 3: Supervisor
        color = "#c8e6c9" if p_score == 1.0 else "#ffcdd2"
        widgets.append({"type": "shape", "content": f"Supervisor\nP:{p_score} | U:{u_score}", "x": 400, "y": 0, "style": {"backgroundColor": color}})
        
        # Lines connecting them
        widgets.append({"type": "connector", "startWidgetId": "w1", "endWidgetId": "w2"})
        widgets.append({"type": "connector", "startWidgetId": "w2", "endWidgetId": "w3"})
        
        # Output JSON definition
        payload = json.dumps({"widgets": widgets}, indent=2)
        print("[Miro API] [SUCCESS] Board components successfully generated and synced.")
        print("             JSON payload excerpt:")
        print("             " + "\n             ".join(payload.split('\n')[:5]) + " ...")
        return payload

# ==========================================
# PITCH DEMONSTRATION RUNNER
# ==========================================
def run_pitch_demo():
    print("=====================================================")
    print(" SHADOW AI BLACKWALL: ENTERPRISE PITCH DEMONSTRATION ")
    print("=====================================================\n")
    
    # 1. Mock a successful LangGraph run
    print("--- 1. Shadow AI LangGraph Execution ---")
    doc_id = "clinical_report_4022"
    original_text = "Patient William Gates (DOB 10/28/1955) visited the clinic for hypertension."
    redacted_text = "Patient John Doe (DOB 01/01/1980) visited the clinic for hypertension."
    manifest = [
        {"type": "NAME", "original": "William Gates", "replacement": "John Doe"},
        {"type": "DATE", "original": "10/28/1955", "replacement": "01/01/1980"}
    ]
    p_score = 1.0
    u_score = 0.95
    print(f"Simulating processing of document '{doc_id}'...")
    print(f"Original : {original_text}")
    print(f"Redacted : {redacted_text}")
    print(f"Result   : P={p_score}, U={u_score}. Passed Supervisor checks.\n")

    # 2. Trigger Integrations
    print("--- 2. Firing Ecosystem Integrations ---")
    
    # -> Solana
    solana = SolanaAuditLogger()
    por_hash = solana.create_proof_hash(original_text, redacted_text, manifest, p_score)
    solana.write_to_chain(por_hash)
    
    # -> Paid.ai
    paid = PaidAIBilling()
    # Mock token counts
    in_tokens = random.randint(300, 800)
    out_tokens = random.randint(150, 400)
    paid.process_billing_event(doc_id, in_tokens, out_tokens, len(manifest), p_score)
    
    # -> Miro
    miro = MiroAgentVisualizer(board_id="v_workspace_9918")
    miro.generate_board_widgets(doc_id, 2, p_score, u_score)

    print("\n=====================================================")
    print(" DEMONSTRATION COMPLETE")
    print("=====================================================\n")

if __name__ == "__main__":
    run_pitch_demo()
