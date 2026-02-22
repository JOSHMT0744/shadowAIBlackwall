import os
import json
import argparse
import sys
from pathlib import Path
from typing import List, Dict

# Ensure backend directory is in path (src lives under backend/src/)
_backend_root = Path(__file__).resolve().parent.parent
if str(_backend_root) not in sys.path:
    sys.path.insert(0, str(_backend_root))

# Fallback for SDK migration if the agents haven't yet
try:
    from google import genai
except ImportError:
    pass

from src.graph.flow import create_arl_workflow
from src.prompts.store import get_prompt
from dotenv import load_dotenv

# Optional Integrations
try:
    from src.integrations.solana_logger import SolanaAuditLogger
    from src.integrations.paid_billing import PaidAIBilling
    from src.integrations.miro_visualizer import MiroAgentVisualizer
    INTEGRATIONS_AVAILABLE = True
except ImportError:
    INTEGRATIONS_AVAILABLE = False

def load_profiles(profiles_dir: Path) -> Dict[str, Dict]:
    if not profiles_dir.is_dir():
        print(f"Error: Profiles directory not found at {profiles_dir}")
        return {}
    
    profiles = {}
    for p_file in profiles_dir.glob("*.json"):
        with open(p_file, 'r', encoding='utf-8') as f:
            data = json.load(f)
            p_id = data.get("id", p_file.stem)
            profiles[p_id] = data
            
    return profiles

def run_batch_evaluation(data_dir: Path, profiles_dir: Path, limit: int = None, save_output: bool = False, output_dir_name: str = "redacted_results", integrate: bool = False, iterations: int = 10):
    load_dotenv()
    
    # Ensure API Key is available for LangGraph nodes if they don't load it themselves
    # LangGraph nodes often expect GOOGLE_API_KEY
    if not os.environ.get("GOOGLE_API_KEY") and os.environ.get("GEMINI_API_KEY"):
        os.environ["GOOGLE_API_KEY"] = os.environ["GEMINI_API_KEY"]
    elif not os.environ.get("GEMINI_API_KEY") and os.environ.get("GOOGLE_API_KEY"):
        os.environ["GEMINI_API_KEY"] = os.environ["GOOGLE_API_KEY"]
        
    profiles = load_profiles(profiles_dir)
    if not profiles:
        return

    workflow = create_arl_workflow()
    
    results = []
    
    # Find all .txt files
    txt_files = list(data_dir.glob("**/*.txt"))
    if not txt_files:
        print(f"No .txt files found in {data_dir}")
        return

    if limit:
        txt_files = txt_files[:limit]
        print(f"Limiting evaluation to {limit} documents.")

    base_dir = Path(__file__).parent.parent
    if save_output:
        res_dir = base_dir / "data" / output_dir_name
        res_dir.mkdir(parents=True, exist_ok=True)
        print(f"Saving redacted results to {res_dir}")

    solana_logger = None
    paid_billing = None
    miro_visualizer = None
    if integrate and INTEGRATIONS_AVAILABLE:
        print("Initializing Ecosystem Integrations (Solana, Paid.ai, Miro)...")
        solana_logger = SolanaAuditLogger()
        paid_billing = PaidAIBilling()
        miro_visualizer = MiroAgentVisualizer()
    elif integrate and not INTEGRATIONS_AVAILABLE:
        print("Warning: --integrate flag provided but integration modules failed to load.")

    for i, file_path in enumerate(txt_files):
        # Filename format: {profile_id}_{safe_type}_{difficulty}.txt
        parts = file_path.stem.split('_')
        # Handle cases where the ID has an underscore (e.g. sample_01)
        if file_path.stem.startswith("sample_"):
            profile_id = f"{parts[0]}_{parts[1]}"
            profile_parts_len = 2
        else:
            profile_id = parts[0]
            profile_parts_len = 1
            
        if len(parts) < profile_parts_len + 2:
            print(f"Skipping file with unexpected name format: {file_path.name}")
            continue
            
        difficulty = parts[-1]
        doc_type = " ".join(parts[profile_parts_len:-1])
        
        profile = profiles.get(profile_id)
        if not profile:
            print(f"Profile {profile_id} not found for file {file_path.name}. Skipping.")
            continue
            
        with open(file_path, 'r', encoding='utf-8') as f:
            text = f.read()
            
        print(f"[{i+1}/{len(txt_files)}] Evaluating {file_path.name}...")
        
        initial_state = {
            "original_text": text,
            "max_iterations": iterations, 
            "iteration": 0,
            "redactor_prompt": get_prompt("scrambler"),
            "scraper_prompt": get_prompt("descrambler"),
            "converged": False,
            "redacted_text": None,
            "redaction_manifest": [],
            "scraper_findings": [],
            "ground_truth_phi": profile.get("annotations", []),
            "privacy_score": None,
            "utility_score": None,
            "combined_score": None,
            "best_q_score": None,
            "best_redacted_text": None,
            "best_redaction_manifest": None,
            "supervisor_feedback": None,
            "framework": "HIPAA",
            "messages": []
        }
        
        try:
            # Run workflow to completion
            final_state = workflow.invoke(initial_state)
            
            p_score = final_state.get("privacy_score", 0.0)
            u_score = final_state.get("utility_score", 0.0)
            q_score = final_state.get("combined_score", 0.0)
            
            results.append({
                "filename": file_path.name,
                "profile_id": profile_id,
                "doc_type": doc_type,
                "difficulty": difficulty,
                "p_score": p_score,
                "u_score": u_score,
                "q_score": q_score
            })
            
            print(f"  -> P: {p_score:.2f}, U: {u_score:.2f}, Q: {q_score:.2f}")

            if save_output:
                # Determine best text
                final_text = final_state.get("best_redacted_text") or final_state.get("redacted_text") or ""
                manifest = final_state.get("best_redaction_manifest") or final_state.get("redaction_manifest") or []
                
                if final_text:
                    # Save structure: [Difficulty]/[Filename]_redacted.txt
                    diff_dir = res_dir / difficulty
                    diff_dir.mkdir(parents=True, exist_ok=True)
                    
                    # Save text
                    save_path = diff_dir / f"{file_path.stem}_redacted.txt"
                    with open(save_path, 'w', encoding='utf-8') as f:
                        f.write(final_text)
                    
                    # Save manifest as JSON
                    manifest_path = diff_dir / f"{file_path.stem}_manifest.json"
                    with open(manifest_path, 'w', encoding='utf-8') as f:
                        json.dump(manifest, f, indent=2)
                        
            # Execute Ecosystem Integrations if enabled
            if integrate and solana_logger and paid_billing and miro_visualizer:
                final_text = final_state.get("best_redacted_text") or final_state.get("redacted_text") or ""
                manifest = final_state.get("best_redaction_manifest") or final_state.get("redaction_manifest") or []
                
                # We need an approximation of tokens for Paid.ai billing here
                in_tokens = len(text) // 4
                out_tokens = len(final_text) // 4
                
                print(f"  [Integrations] Firing ecosystem events for {file_path.name}...")
                
                # 1. Solana Post
                por_hash = solana_logger.create_proof_hash(text, final_text, manifest, p_score)
                solana_logger.write_to_chain(por_hash)
                
                # 2. Paid.ai Billing
                paid_billing.process_billing_event(file_path.name, in_tokens, out_tokens, len(manifest), p_score)
                
                # 3. Miro Visual Sync
                iters = final_state.get("iteration", 0)
                miro_visualizer.sync_board(file_path.name, iters, p_score, u_score)
            
        except Exception as e:
            print(f"Error evaluating {file_path.name}: {e}")

    # Summary Statistics
    if not results:
        print("No results collected.")
        return
        
    print("\n" + "="*50)
    print("BATCH EVALUATION SUMMARY")
    print("="*50)
    
    # Calculate averages by difficulty
    stats = {}
    for r in results:
        d = r['difficulty']
        if d not in stats:
            stats[d] = {"p": [], "u": [], "q": []}
        stats[d]["p"].append(r['p_score'])
        stats[d]["u"].append(r['u_score'])
        stats[d]["q"].append(r['q_score'])
        
    print(f"{'Difficulty':<12} | {'Avg P':<8} | {'Avg U':<8} | {'Avg Q':<8}")
    print("-" * 45)
    for d, scores in stats.items():
        if scores['p']:
            avg_p = sum(scores['p']) / len(scores['p'])
            avg_u = sum(scores['u']) / len(scores['u'])
            avg_q = sum(scores['q']) / len(scores['q'])
            print(f"{d:<12} | {avg_p:<8.4f} | {avg_u:<8.4f} | {avg_q:<8.4f}")
        
    total_avg_q = sum(r['q_score'] for r in results) / len(results)
    print("-" * 45)
    print(f"{'TOTAL AVG':<12} | {'':<8} | {'':<8} | {total_avg_q:<8.4f}")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run batch evaluation on generated training data.")
    parser.add_argument("--dir", type=str, default="data/training_docs", help="Directory containing generated .txt files.")
    parser.add_argument("--profiles-dir", type=str, default="src/data/synthetic", help="Directory containing original sample_XX.json files.")
    parser.add_argument("--limit", type=int, help="Limit the number of documents to evaluate.")
    parser.add_argument("--save", action="store_true", help="Save the final redacted documents and manifests to data/redacted_results/")
    parser.add_argument("--outname", type=str, default="redacted_results", help="Directory name for saved outputs.")
    parser.add_argument("--integrate", action="store_true", help="Run Solana, Paid.ai, and Miro ecosystem integrations on each evaluated document.")
    parser.add_argument("--iterations", type=int, default=10, help="Maximum number of ARL iterations per document.")
    
    args = parser.parse_args()
    
    base_dir = Path(__file__).parent.parent
    data_dir = Path(args.dir)
    if not data_dir.is_absolute():
        data_dir = base_dir / data_dir
        
    profiles_dir = Path(args.profiles_dir)
    if not profiles_dir.is_absolute():
        profiles_dir = base_dir / profiles_dir
        
    run_batch_evaluation(data_dir, profiles_dir, limit=args.limit, save_output=args.save, output_dir_name=args.outname, integrate=args.integrate, iterations=args.iterations)
