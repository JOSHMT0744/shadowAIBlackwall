import argparse
import cProfile
import io
import json
import pstats
import sys
import time
from pathlib import Path

# Ensure backend root is in path (src lives under backend/src/)
_backend_root = Path(__file__).resolve().parent.parent
if str(_backend_root) not in sys.path:
    sys.path.insert(0, str(_backend_root))

from src.graph.flow import create_arl_workflow
from src.memory.agent_memory import close_memory_store
from src.prompts.store import get_prompt
from dotenv import load_dotenv


def _parse_args():
    p = argparse.ArgumentParser(description="Run ARL evaluation on synthetic data.")
    p.add_argument(
        "--profile",
        action="store_true",
        help="Enable pipeline profiling: record per-node and supervisor sub-step timings and print a summary.",
    )
    p.add_argument(
        "--profile-cprofile",
        action="store_true",
        help="Run the workflow under cProfile and print top 40 by cumulative time (implies --profile for timing summary).",
    )
    p.add_argument(
        "--iterations",
        type=int,
        default=10,
        help="Maximum number of ARL iterations per document.",
    )
    return p.parse_args()


def load_data():
    data_path = Path(__file__).parent.parent / "src" / "data" / "synthetic" / "sample_01.json"
    with open(data_path, "r", encoding="utf-8") as f:
        return json.load(f)

def run_evaluation():
    load_dotenv()
    args = _parse_args()
    profile = args.profile or args.profile_cprofile
    profile_cprofile = args.profile_cprofile

    print("Loading synthetic data...")
    data = load_data()
    original_text = data.get("text", "")
    
    print("\n--- Starting Evaluation Run ---")
    print(f"Original Text Length: {len(original_text)} chars")
    if profile:
        print("Profiling: enabled (per-node and supervisor sub-step timings)")
    if profile_cprofile:
        print("Profiling: cProfile enabled (will print top 40 by cumulative time)")
    
    # Initialize LangGraph workflow
    workflow = create_arl_workflow()
    
    # Configure initial state based on RedactionState structure
    initial_state = {
        "original_text": original_text,
        "max_iterations": args.iterations,
        "iteration": 0,
        "redactor_prompt": get_prompt("scrambler"),
        "scraper_prompt": get_prompt("descrambler"),
        "converged": False,
        "redacted_text": None,
        "redaction_manifest": [],
        "scraper_findings": [],
        "ground_truth_phi": data.get("annotations", []),
        "privacy_score": None,
        "utility_score": None,
        "combined_score": None,
        "best_q_score": None,
        "best_redacted_text": None,
        "best_redaction_manifest": None,
        "supervisor_feedback": None,
        "redactor_memories": None,
        "scraper_memories": None,
        "prompt_history": None,
        "framework": "HIPAA",
        "messages": [],
    }
    if profile:
        initial_state["profile"] = True
        initial_state["profile_timings"] = []
    
    print("\nRunning ARL Workflow (this might take a minute)...")
    
    node_timings = []  # (node_name, iteration, duration_sec)
    t_last = time.perf_counter()

    def run_stream():
        nonlocal t_last, node_timings
        final_state = dict(initial_state)
        for event in workflow.stream(initial_state):
            for node_name, state_update in event.items():
                t_now = time.perf_counter()
                if profile:
                    node_timings.append((node_name, state_update.get("iteration"), t_now - t_last))
                t_last = t_now
                final_state.update(state_update)
                iteration = state_update.get("iteration", "N/A")
                print(f"\n[{node_name.upper()} Node Completed]")
                
                if node_name == "supervisor":
                    p_score = state_update.get("privacy_score")
                    u_score = state_update.get("utility_score")
                    q_score = state_update.get("combined_score")
                    feedback = state_update.get("supervisor_feedback", "")
                    
                    print(f"--- Iteration {iteration} Scores ---")
                    print(f"Privacy (P): {p_score:.4f}" if p_score is not None else "Privacy (P): N/A")
                    print(f"Utility (U): {u_score:.4f}" if u_score is not None else "Utility (U): N/A")
                    print(f"Combined (Q): {q_score:.4f}" if q_score is not None else "Combined (Q): N/A")
                    print(f"Supervisor Analysis:\n{feedback}")
                    
                elif node_name == "redactor":
                    manifest = state_update.get("redaction_manifest", [])
                    print(f"Redaction Manifest Entries: {len(manifest)}")
                    
                elif node_name == "scraper":
                    findings = state_update.get("scraper_findings", [])
                    print(f"Scraper Findings: {len(findings)}")
        return final_state

    if profile_cprofile:
        prof = cProfile.Profile()
        prof.enable()
    final_state = run_stream()
    if profile_cprofile:
        prof.disable()

    if profile:
        _print_profiling_summary(node_timings, final_state.get("profile_timings") or [])

    if profile_cprofile:
        _print_cprofile_stats(prof)

    print("\n--- Evaluation Run Finished ---")
    print("Check backend/src/prompts/history/ for prompt history.")
    # Output final redacted document (best by Q-score, or last redacted if no best)
    final_redacted = final_state.get("best_redacted_text") or final_state.get("redacted_text")
    if final_redacted:
        print("\n--- Final Redacted Document ---")
        print(final_redacted)
    else:
        print("\n(No redacted document produced.)")
    close_memory_store()


def _print_profiling_summary(node_timings: list, step_timings: list) -> None:
    """Print a table of per-node and supervisor sub-step durations."""
    print("\n" + "=" * 60)
    print("--- Profiling summary (runtime bottlenecks) ---")
    print("=" * 60)
    if node_timings:
        print("\nPer-node wall time (each node invocation):")
        print(f"  {'Node':<14} {'Iteration':<10} {'Duration (s)':<14}")
        print("  " + "-" * 38)
        for node_name, it, dur in node_timings:
            print(f"  {node_name:<14} {str(it):<10} {dur:.3f}")
        total_node = sum(t[2] for t in node_timings)
        print(f"  {'(total)':<14} {'':<10} {total_node:.3f}")
    if step_timings:
        print("\nSupervisor sub-steps (cumulative across iterations):")
        print(f"  {'Step':<28} {'Duration (s)':<14}")
        print("  " + "-" * 42)
        by_step = {}
        for s in step_timings:
            step = s.get("step", "?")
            by_step[step] = by_step.get(step, 0) + s.get("duration_sec", 0)
        for step, dur in sorted(by_step.items(), key=lambda x: -x[1]):
            print(f"  {step:<28} {dur:.3f}")
        print(f"  {'(total supervisor sub-steps)':<28} {sum(by_step.values()):.3f}")
    print("=" * 60)


def _print_cprofile_stats(prof: cProfile.Profile) -> None:
    s = io.StringIO()
    ps = pstats.Stats(prof, stream=s).sort_stats(pstats.SortKey.CUMULATIVE)
    ps.print_stats(40)
    print("\n--- cProfile top 40 (cumulative time) ---")
    print(s.getvalue())


if __name__ == "__main__":
    run_evaluation()
