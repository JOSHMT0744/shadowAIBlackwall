import os
import json
import hashlib
from datetime import datetime, timezone
from typing import Optional

try:
    from solana.rpc.api import Client
    from solana.transaction import Transaction
    from solders.pubkey import Pubkey
    from solders.keypair import Keypair
    from solders.instruction import Instruction
    SOLANA_AVAILABLE = True
except ImportError:
    SOLANA_AVAILABLE = False


class SolanaAuditLogger:
    """
    Writes a Proof of Redaction (PoR) hash to the Solana blockchain.
    Uses the SPL Memo program to embed the hash permanently on-chain.
    """
    def __init__(self, rpc_url: str = "https://api.devnet.solana.com"):
        self.rpc_url = rpc_url
        
        if SOLANA_AVAILABLE:
            self.memo_program_id = Pubkey.from_string("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr")
            self.client = Client(self.rpc_url)
            # Try to load a keypair from env, otherwise generate a throwaway one for demo purposes
            private_key_str = os.environ.get("SOLANA_PRIVATE_KEY")
            if private_key_str:
                # Expecting a JSON array string like "[1,2,3...]"
                try:
                    secret = json.loads(private_key_str)
                    self.payer = Keypair.from_bytes(bytes(secret))
                except Exception as e:
                    print(f"[Solana Config] Warning: Invalid SOLANA_PRIVATE_KEY format. Using ephemeral keypair.")
                    self.payer = Keypair()
            else:
                self.payer = Keypair()
        else:
            print("[Solana Config] Warning: solana library not installed. Falling back to mock mode.")

    def create_proof_hash(self, original_text: str, redacted_text: str, manifest: list, p_score: float) -> str:
        """Create a cryptographically secure hash representing the entire redaction event."""
        payload = json.dumps({
            "original_len": len(original_text),
            "redacted_text": redacted_text,
            "manifest_keys": [m.get("type", "UNKNOWN") for m in manifest],
            "privacy_score": p_score,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }, sort_keys=True).encode('utf-8')
        
        return hashlib.sha256(payload).hexdigest()

    def write_to_chain(self, por_hash: str) -> Optional[str]:
        """
        Record the hash on the Solana blockchain using the Memo program.
        Returns the transaction signature if successful.
        """
        if not SOLANA_AVAILABLE:
            print(f"[Solana RPC] [MOCK] Tx Confirmed. PoR Hash: {por_hash}")
            return "mock_signature_solana_not_installed"

        # Format the memo message
        memo_message = f"ShadowAI_PoR_v1:{por_hash}"
        
        # Create Memo Instruction
        # The memo program takes a string encoded as UTF-8
        instruction = Instruction(
            program_id=self.memo_program_id,
            accounts=[], # No accounts needed for simple memo
            data=memo_message.encode('utf-8')
        )
        
        # Build Transaction
        recent_blockhash = self.client.get_latest_blockhash().value.blockhash
        txn = Transaction(recent_blockhash=recent_blockhash, fee_payer=self.payer.pubkey())
        txn.add(instruction)
        
        print(f"[Solana RPC] Initiating transaction to Memo Program on {self.rpc_url}...")
        
        try:
            # Send transaction
            # Note: For this to work on Devnet, the payer account needs some SOL for fees.
            # If using an ephemeral keypair without airdrop, this will fail with insufficient funds.
            # We wrap it in a try-except to handle this gracefully during pitches without funding.
            txn_sig = self.client.send_transaction(txn, self.payer).value
            print(f"[Solana RPC] [SUCCESS] Transaction Confirmed.")
            print(f"             PoR Hash: {por_hash[:16]}...{por_hash[-16:]}")
            print(f"             Tx Signature: {txn_sig}")
            return str(txn_sig)
        except Exception as e:
            # If we hit an error (like insufficient funds for the ephemeral account), 
            # we print it clearly but don't crash the pipeline.
            print(f"[Solana RPC] [ERROR] Failed to execute transaction: {e}")
            print(f"             Ensure SOLANA_PRIVATE_KEY is set and funded. PoR Hash generated: {por_hash}")
            return None

if __name__ == "__main__":
    # Test execution
    logger = SolanaAuditLogger()
    h = logger.create_proof_hash("Sample PHI", "Sample Redacted", [], 1.0)
    logger.write_to_chain(h)
