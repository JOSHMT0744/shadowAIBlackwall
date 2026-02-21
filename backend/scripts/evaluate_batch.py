import os
import json
import argparse
import sys
from pathlib import Path
from typing import List, Dict

# Ensure project root is in path
sys.path.append(str(Path(__file__).parent.parent.parent))

# Fallback for SDK migration if the agents haven't yet
try:
    from google import genai
except ImportError:
    pass

from backend.src.graph.flow import create_arl_workflow
from backend.src.prompts.store import get_prompt
from dotenv import load_dotenv

def load_profiles(profiles_path: Path) -> Dict[str, Dict]:
    if not profiles_path.exists():
        print(f"Error: Profiles file not found at {profiles_path}")
        return {}
    
    with open(profiles_path, 'r', encoding='utf-8') as f:
        profiles_list = json.load(f)
    
    # Index by ID for quick lookup
    return {p.get("ID", p.get("id", "")): p for p in profiles_list}

def profile_to_gt_phi(profile: Dict) -> List[Dict]:
    gt_phi = []
    # Map profile fields to standard annotation format
    mapping = {
        "Full Name": "NAME",
        "Date of Birth": "DATE",
        "Social Security Number": "SSN",
        "Medical Record Number": "MRN",
        "Phone Number": "PHONE",
        "Email Address": "EMAIL",
        "Physical Address": "LOCATION",
        "Primary Diagnosis": "CONDITION",
        "Secondary Condition": "CONDITION",
        "Current Medications": "MEDICATION"
    }
    
    for field, phi_type in mapping.items():
        val = profile.get(field)
        if val:
            if isinstance(val, list):
                for v in val:
                    gt_phi.append({"value": str(v), "type": phi_type})
            else:
                gt_phi.append({"value": str(val), "type": phi_type})
    
    return gt_phi

def run_batch_evaluation(data_dir: Path, profiles_path: Path, limit: int = None, save_output: bool = False, output_dir_name: str = "redacted_results"):
    load_dotenv()
    
    # Ensure API Key is available for LangGraph nodes if they don't load it themselves
    # LangGraph nodes often expect GOOGLE_API_KEY
    if not os.environ.get("GOOGLE_API_KEY") and os.environ.get("GEMINI_API_KEY"):
        os.environ["GOOGLE_API_KEY"] = os.environ["GEMINI_API_KEY"]
    elif not os.environ.get("GEMINI_API_KEY") and os.environ.get("GOOGLE_API_KEY"):
        os.environ["GEMINI_API_KEY"] = os.environ["GOOGLE_API_KEY"]
        
    profiles = load_profiles(profiles_path)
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

    print(f"Starting batch evaluation on {len(txt_files)} documents...")

    for i, file_path in enumerate(txt_files):
        # Filename format: {profile_id}_{safe_type}_{difficulty}.txt
        parts = file_path.stem.split('_')
        if len(parts) < 3:
            print(f"Skipping file with unexpected name format: {file_path.name}")
            continue
            
        profile_id = parts[0]
        difficulty = parts[-1]
        doc_type = " ".join(parts[1:-1])
        
        profile = profiles.get(profile_id)
        if not profile:
            print(f"Profile {profile_id} not found for file {file_path.name}. Skipping.")
            continue
            
        with open(file_path, 'r', encoding='utf-8') as f:
            text = f.read()
            
        print(f"[{i+1}/{len(txt_files)}] Evaluating {file_path.name}...")
        
        initial_state = {
            "original_text": text,
            "max_iterations": 2, 
            "iteration": 0,
            "scrambler_prompt": get_prompt("scrambler"),
            "descrambler_prompt": get_prompt("descrambler"),
            "converged": False,
            "redacted_text": None,
            "redaction_manifest": [],
            "descrambler_findings": [],
            "ground_truth_phi": profile_to_gt_phi(profile),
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
    parser.add_argument("--profiles", type=str, default="data/training_docs/generated_profiles.json", help="Path to profiles JSON.")
    parser.add_argument("--limit", type=int, help="Limit the number of documents to evaluate.")
    parser.add_argument("--save", action="store_true", help="Save the final redacted documents and manifests to data/redacted_results/")
    parser.add_argument("--outname", type=str, default="redacted_results", help="Directory name for saved outputs.")
    
    args = parser.parse_args()
    
    base_dir = Path(__file__).parent.parent
    data_dir = Path(args.dir)
    if not data_dir.is_absolute():
        data_dir = base_dir / data_dir
        
    profiles_path = Path(args.profiles)
    if not profiles_path.is_absolute():
        profiles_path = base_dir / profiles_path
        
    run_batch_evaluation(data_dir, profiles_path, limit=args.limit, save_output=args.save, output_dir_name=args.outname)
