# shadowAIBlackwall

An agentic AI security obfuscator designed to redact sensitive information from documents without losing meaning.

## Project Overview

shadowAIBlackwall uses an adversarial multi-agent system built on **LangGraph** to automate redaction and verification. Three agents work in a loop:

- **Scrambler (Redactor):** Replaces PHI with short, context-aware **abstract references** (e.g. "the patient", "the facility") while preserving meaning and sentence flow. The scrambler has a fixed **immutable goal** (defined in code as `SCRAMBLER_IMMUTABLE_GOAL`) that is never overwritten by the supervisor; only the execution instructions evolve across iterations.
- **Descrambler (Evaluator):** Acts as an adversary and tries to reconstruct redacted PHI from the obfuscated text.
- **Supervisor:** Scores both agents (privacy + utility), stores experience in **Mem0**, and uses **DSPy GEPA** to evolve their system prompts for the next round.

The loop runs until the combined quality score **Q** is high enough or the maximum iteration count is reached.

---

## LangGraph Process: Start to Finish

### High-level flow

1. **Input:** A document (e.g. medical text) and optional `max_iterations` and `framework` (HIPAA/GDPR).
2. **Initial state** is built: `original_text`, initial prompts from store/history, `iteration=0`, `converged=False`, and empty manifests/findings.
3. **Scrambler** runs first: it receives the current system prompt (and any retrieved memories), plus the document, and returns `redacted_text` and a `redaction_manifest` (each substitution with category and reasoning).
4. **Descrambler** runs next: it receives the redacted text and its prompt (and memories), and returns `descrambler_findings` (inferred PHI with confidence scores).
5. **Supervisor** runs:
   - Computes **P** (privacy), **U** (utility), and **Q** = 0.7×P + 0.3×U.
   - Stores this iteration’s experience in Mem0 for both agents.
   - Retrieves relevant past memories for scrambler and descrambler.
   - If not converged: runs the GEPA reflective optimizer to produce new full system prompts, saves them to prompt history, and passes them (and the retrieved memories) into state for the next iteration.
   - Sets `converged` to true if **Q ≥ 0.85** or **iteration ≥ max_iterations**.
6. **Conditional edge:** If `converged`, the graph ends; otherwise the next node is **Scrambler** again (same state, updated prompts and memories).
7. **Output:** The API returns the best redacted text (by Q), manifest, findings, scores, iteration count, and converged flag.

### Workflow graph

```mermaid
flowchart LR
    subgraph ARL_loop ["ARL Loop"]
        Scrambler
        Descrambler
        Supervisor
    end
    Start(["Start"]) --> Scrambler
    Scrambler -->|"redacted_text, manifest"| Descrambler
    Descrambler -->|findings| Supervisor
    Supervisor -->|"converged?"| Decision{"converged?"}
    Decision -->|No| Scrambler
    Decision -->|Yes| End(["End"])
```

- **Entry point:** Scrambler.
- **Edges:** Scrambler → Descrambler → Supervisor → (conditional) Scrambler or End.

### State and data flow per iteration

```mermaid
flowchart TD
    subgraph state ["RedactionState"]
        orig["original_text"]
        red["redacted_text"]
        manifest["redaction_manifest"]
        findings["descrambler_findings"]
        scores["P, U, Q scores"]
        best["best_q_score, best_redacted_text, best_manifest"]
        iter["iteration, max_iterations"]
        prompts["scrambler_prompt, descrambler_prompt"]
        mems["scrambler_memories, descrambler_memories"]
        conv["converged"]
    end

    Scrambler -->|writes| red
    Scrambler -->|writes| manifest
    Descrambler -->|"reads red, writes"| findings
    Supervisor -->|"reads all, writes"| scores
    Supervisor -->|writes| best
    Supervisor -->|writes| prompts
    Supervisor -->|writes| mems
    Supervisor -->|writes| conv
    Supervisor -->|increments| iter
```

- **Scrambler** reads `original_text`, `scrambler_prompt`, `scrambler_memories`, `framework`; writes `redacted_text`, `redaction_manifest`.
- **Descrambler** reads `redacted_text`, `descrambler_prompt`, `descrambler_memories`, `framework`; writes `descrambler_findings`.
- **Supervisor** reads full state to compute P, U, Q; reads/writes Mem0 and prompt history; writes scores, best outputs, updated prompts, memories, `converged`, and `iteration`.

### Optimization layer (Mem0 + GEPA + prompt history)

```mermaid
flowchart TD
    Supervisor -->|"scores, findings, experience text"| Mem0["Mem0 Memory"]
    Mem0 -->|store_experience| Store["Store"]
    Mem0 -->|retrieve_relevant_memories| Retrieve["Retrieve"]
    Retrieve -->|"memories + history summary"| GEPA["DSPy GEPA Optimizer"]
    Supervisor -->|"current prompt, scores, findings"| GEPA
    GEPA -->|"reflection + improved_prompt"| History["Prompt History"]
    History -->|"get_latest / get_best"| Store
    Store -->|"scrambler.txt, descrambler.txt"| FileStore["File store"]
    FileStore -->|get_prompt| Scrambler
    FileStore -->|get_prompt| Descrambler
```

- Each iteration: Supervisor formats **experience** (scores, manifest size, findings summary) and calls **store_experience** for both agents.
- Supervisor **retrieves** relevant memories (e.g. “improve privacy score reduce PHI leakage” for scrambler).
- **GEPA** (ReflectOnFeedback → GenerateImprovedPrompt) produces a new **full** system prompt and a reflection string.
- **Prompt history** (JSON per agent) records each version with iteration, Q-score, and reflection; **get_best_prompt** / **get_latest_prompt** feed the next run.
- **get_prompt()** in `store.py` resolves: structured history (latest/best) → versioned `.txt` files → hard-coded defaults.

### Scoring (Q = 0.7×P + 0.3×U)

- **P (Privacy):** 0.5×P1 + 0.5×P2  
  - **P1:** Entity recall (manifest coverage vs ground-truth PHI when provided).  
  - **P2:** 1 − adversary reconstruction rate (how many ground-truth PHI the descrambler correctly inferred).
- **U (Utility):** 0.5×U1 + 0.5×U2  
  - **U1:** Semantic similarity (e.g. sentence embeddings) between original and redacted text.  
  - **U2:** Over-redaction penalty (word-count ratio).

When `ground_truth_phi` is missing, privacy defaults to 1.0; utility falls back to 0.8 if the embedding model is unavailable.

#### What Q, P, and U mean for the Scrambler–Descrambler relationship

- **Scrambler** is rewarded when **Q** is high: it must both **protect PHI** (so **P** is high) and **preserve meaning** (so **U** is high).  
  - **P** goes up when the scrambler’s redactions are complete (P1) and when the **descrambler fails to reconstruct** the original PHI (P2). So a high P means the scrambler is winning the adversarial game: the descrambler cannot reliably recover what was redacted.

- **Descrambler** is the adversary: it tries to **reconstruct** redacted PHI from the obfuscated text.  
  - When the descrambler correctly infers ground-truth PHI, **P2** drops (reconstruction rate goes up), so **P** and thus **Q** drop. When the descrambler finds little or nothing that matches ground truth, P2 and P are high—the scrambler’s obfuscation is effective.

- **Q** is the single number the loop optimizes: **Q = 0.7×P + 0.3×U**.  
  - It favors **privacy (P)** over **utility (U)**. The supervisor uses Q to decide the “best” redaction so far (`best_q_score`, `best_redacted_text`, `best_redaction_manifest`) and to decide when to stop (e.g. **Q ≥ 0.85** or max iterations). So a high Q means the current scrambler output is both hard for the descrambler to break and still usable (good utility).

---

## How to Run

### Prerequisites

- **Python 3.10+** (backend)
- **Node.js 18+** and **pnpm** (frontend)
- Backend dependencies installed (see below)
- **GOOGLE_API_KEY** in `backend/.env` for Gemini (agents, Mem0, DSPy GEPA)

### Install backend dependencies

From the **project root**:

```bash
cd backend
pip install -r requirements.txt
# or
pip install -e .
```

Ensure `backend/.env` exists (copy from `backend/.env.example` if present) and contains at least:

```env
GOOGLE_API_KEY=your_google_api_key_here
```

### Quick start: full stack (vault UI + redaction)

1. **Start the backend** (must run from the `backend` directory so `src` is on the path):

   ```bash
   cd backend
   uvicorn src.main:app --reload --host 0.0.0.0 --port 8000
   ```

   If you see `ModuleNotFoundError: No module named 'src'` (e.g. when using reload from the project root), use the helper script instead:

   ```bash
   python backend/run.py
   ```

   The API will be at `http://localhost:8000` (health: `GET /api/health`).

2. **Start the frontend** (from the project root):

   ```bash
   cd frontend
   pnpm install
   pnpm dev
   ```

   Open [http://localhost:3000](http://localhost:3000). Create or open a vault, upload a `.md` or `.txt` file; the frontend will stream redaction from the backend and mark the document **Secured** when done.

3. **If the UI does not update after a document is processed** (e.g. the card still shows "New Upload" or the Secure button does not appear), **refresh the page** once. The backend has already saved the redacted result; a refresh reloads the vault state from the server.

### Option 1: Run only the FastAPI server

From the **backend** directory:

```bash
cd backend
uvicorn src.main:app --reload --host 0.0.0.0 --port 8000
```

Then send a redaction request:

```bash
curl -X POST http://localhost:8000/api/redact \
  -H "Content-Type: application/json" \
  -d '{"text": "Patient John Doe, DOB 01/01/1980, was seen on 2024-01-15.", "max_iterations": 3}'
```

The response includes `redacted_text`, `redaction_manifest`, `descrambler_findings`, `privacy_score`, `utility_score`, `combined_score`, `iteration`, and `converged`.

**Streaming (NDJSON):** For live updates per node, use `POST /api/redact/stream` with the same JSON body. The response is newline-delimited JSON; the frontend uses this for vault uploads and proxies it via Next.js routes under `/api/redact` and `/api/redact/stream`.

### Option 2: Run the evaluation script (single document, streaming logs)

From the **backend** directory:

```bash
cd backend
python scripts/evaluate.py
```

This loads `backend/src/data/synthetic/sample_01.json`, runs the LangGraph workflow with **streaming**, and prints per-node updates (scrambler manifest count, descrambler findings count, supervisor P/U/Q and feedback). It uses `ground_truth_phi` from the JSON for privacy scoring.

To use another sample, change the path in `scripts/evaluate.py` (e.g. `sample_02.json`). To **profile runtime bottlenecks**, run with `--profile` (per-node and supervisor sub-step timings) or `--profile-cprofile` (adds cProfile and prints top 40 by cumulative time).

### Option 3: Generate synthetic data first

From the **project root** (with venv that has backend deps):

```bash
python backend/scripts/generate_data.py
```

See the “Generating synthetic data” section below for options (`--count`, `--seed`, `--out-dir`, `--md`).

---

## How to Debug

### 1. Stream the workflow (see each node’s output)

Use the same pattern as `scripts/evaluate.py`: call `workflow.stream(initial_state)` and print each event:

```python
for event in workflow.stream(initial_state):
    for node_name, state_update in event.items():
        print(node_name, state_update)
```

This shows the state delta after each node (scrambler, descrambler, supervisor) without modifying the code.

### 2. Inspect prompts and history

- **Structured prompt history (JSON):**  
  `backend/src/prompts/history/scrambler_history.json` and `descrambler_history.json`  
  Each entry has `iteration`, `prompt`, `q_score`, `reflection`, `is_best`.
- **Latest file-based prompts:**  
  `backend/src/prompts/latest/scrambler.txt`, `descrambler.txt` (if saved).
- **Fallback defaults:**  
  Defined in `backend/src/prompts/store.py` (`DEFAULT_SCRAMBLER`, `DEFAULT_DESCRAMBLER`).

### 3. Logging and errors

- Supervisor catches GEPA and Mem0 errors and prints messages like `[Supervisor] Scrambler optimisation failed: ...`; the loop can still converge (e.g. by keeping the current prompt).
- Mem0/API errors: ensure `GOOGLE_API_KEY` is set and that the Mem0 config in `backend/src/memory/agent_memory.py` matches your environment.
- **`Error in new_retrieved_facts: Expecting property name enclosed in double quotes`** — Known Mem0 + Gemini issue: the LLM sometimes returns malformed JSON during memory fact extraction, so Mem0 logs this and may skip that add. The evaluation continues. Workarounds: upgrade `mem0ai` when a fix is released; or configure Mem0 to use a different LLM (e.g. OpenAI) in `agent_memory.py` if you need fully reliable memory writes.
- For more verbose Python logging:

```bash
cd backend
python -c "
import logging
logging.basicConfig(level=logging.DEBUG)
# then run your script or invoke the workflow
"
```

### 4. Unit tests

Run scoring and local tests from the backend directory:

```bash
cd backend
python -m pytest src/tests/ -v
# or run a single test file
python src/tests/test_scoring.py
```

### 5. UI not updating after redaction

- After a document is processed in the vault, the card should show **Secured** and the Secure button in the doc viewer should become available. If the UI does not update, **refresh the page** once; the backend has already persisted the redacted text and manifest.

### 6. Reduce cost / speed up

- The vault upload flow uses `max_iterations: 1` by default for faster results. Lower `max_iterations` (e.g. 1) in the API request or in `evaluate.py` for other use cases.
- In `backend/src/optimization/prompt_optimizer.py`, the DSPy LM is configured with `temperature=0.4`; you can point it at a smaller/faster model in `_ensure_dspy_configured()` if needed.
- Mem0 and GEPA both call Gemini; failures or timeouts will show in the console where you run the server or script.

---

## Generating synthetic data

The backend includes a script that generates synthetic medical reports (Markdown) with HIPAA-aligned PHI and character-offset annotations for evaluation.

**From the project root** (with the backend virtualenv activated if you use one):

```bash
python backend/scripts/generate_data.py
```

**Options:**

| Option | Description | Default |
|--------|-------------|---------|
| `--count N` | Number of reports to generate | 50 |
| `--seed N` | Random seed for reproducibility | 42 |
| `--out-dir PATH` | Output directory for JSON files | `backend/src/data/synthetic` |
| `--md` | Also write `.md` files for each report | off |

**Examples:**

```bash
# Generate 20 reports with seed 123
python backend/scripts/generate_data.py --count 20 --seed 123

# Generate 100 reports and also write Markdown files
python backend/scripts/generate_data.py --count 100 --md

# Write to a custom directory
python backend/scripts/generate_data.py --out-dir ./my_data
```

The script uses the **Faker** library when available for richer fake data; without it, it falls back to built-in data.

---

## Tech Stack

- **Frontend:** Next.js
- **Backend:** LangGraph (Python)
- **Frameworks:** LangChain, Google Gemini (langchain-google-genai), DSPy (GEPA), Mem0 (mem0ai)
- **Scoring:** sentence-transformers, scikit-learn (optional, for utility)

## Technical Documentation

For a detailed breakdown of the system architecture, agent roles, and adversarial reinforcement learning loop, see:

- [ARCHITECTURE.md](./ARCHITECTURE.md)
