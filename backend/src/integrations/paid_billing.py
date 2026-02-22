import os
import requests
import json
import time

class PaidAIBilling:
    """
    Submits billing events to Paid.ai's REST API.
    If no API key is provided, it simulates the network request.
    """
    def __init__(self, api_url: str = "https://api.paid.ai/v1/billing/events"):
        self.api_url = api_url
        self.api_key = os.environ.get("PAID_AI_API_KEY")
        
        # AI cost parameters (Gemini 2.5 Pro approximations)
        self.cost_per_1k_input = 0.00125
        self.cost_per_1k_output = 0.00375
        
        # Customer Value Pricing
        self.price_per_doc_base = 0.05
        self.price_per_phi_blocked = 0.25 # High value for stopping a leak

    def process_billing_event(self, doc_id: str, input_tokens: int, output_tokens: int, phi_blocked_count: int, p_score: float) -> bool:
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

        print(f"[Paid.ai] Generating billing payload...")
        print(f"   -> Tokens Used: {input_tokens} In / {output_tokens} Out")
        print(f"   -> Raw Inference Cost: ${raw_cost:.5f}")
        print(f"   -> Value Billed (Paid.ai): ${client_charge:.2f} ({phi_blocked_count} PHI secured)")
        print(f"   -> Gross Margin: ${gross_margin:.5f} ({margin_pct:.1f}%)")

        payload = {
            "customer_id": "cust_demo_enterprise",
            "event_type": "redaction_job",
            "metadata": {
                "document_id": doc_id,
                "phi_blocked": phi_blocked_count,
                "privacy_score": p_score,
                "inference_cost_usd": raw_cost,
                "charge_amount_usd": client_charge
            }
        }
        
        if not self.api_key:
            print("[Paid.ai Config] Warning: PAID_AI_API_KEY not set. Operating in Dry-Run mode.")
            return True
            
        try:
            headers = {
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json"
            }
            # Add reasonable timeout so we don't hang pitched demos
            response = requests.post(self.api_url, json=payload, headers=headers, timeout=5.0)
            
            if response.status_code in [200, 201, 202]:
                print(f"[Paid.ai] [SUCCESS] Invoiced. Event accepted.")
                return True
            else:
                print(f"[Paid.ai] [ERROR] Failed to post event: {response.text}")
                return False
        except Exception as e:
            print(f"[Paid.ai] [ERROR] Network failure connecting to Paid.ai: {e}")
            return False

if __name__ == "__main__":
    b = PaidAIBilling()
    b.process_billing_event("doc123", 450, 120, 3, 1.0)
