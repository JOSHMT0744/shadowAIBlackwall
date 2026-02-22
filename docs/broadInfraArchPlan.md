---
name: LangGraph Adversarial Redaction
overview: Design a 3-agent LangGraph system (Scrambler, Descrambler, Supervisor) that adversarially redacts HIPAA Safe Harbor PHI from clinical text, scoring redaction quality on privacy vs utility, with self-adaptive prompt refinement.
todos:
  - id: prereqs
    content: "Establish prerequisites: HIPAA taxonomy config, synthetic dataset, state schema, and initial prompt templates (v0)"
    status: pending
  - id: scoring
    content: "Implement scoring framework: privacy score (entity recall + adversary reconstruction rate), utility score (semantic preservation + over-redaction penalty), combined Q score"
    status: pending
  - id: agents
    content: "Build the 3 agents: Scrambler, Descrambler, Supervisor with Gemini API integration and structured output"
    status: pending
  - id: langgraph
    content: "Wire LangGraph flow: state transitions, convergence logic, iteration control"
    status: pending
  - id: prompting
    content: "Implement self-adaptive prompting: supervisor-driven prompt patches, few-shot accumulation, prompt versioning"
    status: pending
  - id: eval
    content: Run evaluation loop on synthetic dataset, validate scoring, tune alpha/lambda weights
    status: pending
isProject: false
---

# LangGraph Adversarial PHI Redaction Engine — Infrastructure Design

## 1. Core Architecture

Three agents in an adversarial loop, orchestrated by LangGraph:

```mermaid
graph TD
    Input["Raw Clinical Text"] --> Scrambler
    Scrambler --> RedactedText["Redacted Text + Redaction Log"]
    RedactedText --> Descrambler
    Descrambler --> Findings["Inferred PHI + Confidence"]
    Findings --> Supervisor
    Supervisor -->|"Not converged"| Scrambler
    Supervisor -->|"Converged"| Output["Safe Redacted Text"]
    Supervisor -->|"Prompt updates"| PromptStore["Prompt Store"]
    PromptStore -->|"Improved prompts"| Scrambler
    PromptStore -->|"Improved prompts"| Descrambler
```

### Agent Roles

**Scrambler Agent (Defender)**

- Input: raw text + current prompt template
- Output: redacted text + structured redaction manifest (what was changed, why, which HIPAA category)
- Techniques: entity replacement with plausible surrogates, generalization ("42 years old" to "middle-aged adult"), date shifting, sentence restructuring
- Objective: **minimize information loss** while removing all PHI

**Descrambler Agent (Adversary)**

- Input: redacted text **only** (no access to original)
- Output: list of suspected PHI with confidence scores and reasoning
- Techniques: contextual inference, linguistic pattern analysis, cross-referencing internal consistency
- Objective: **reconstruct as much PHI as possible**

**Supervisor Agent (Referee)**

- Input: original text, redacted text, scrambler manifest, descrambler findings
- Output: privacy score, utility score, combined score, prompt feedback
- Objective: evaluate both agents, decide convergence, generate prompt improvements

---

## 2. Scoring Framework — How to Score Redaction Quality

This is the critical design decision. Two competing objectives must be balanced:

### Dimension A: Privacy Score (P)

Measures how effectively PHI was removed. Composed of two sub-scores:

**P1 — Entity Recall (ground truth based)**

- Compare scrambler output against known PHI annotations
- `P1 = |PHI entities redacted| / |total PHI entities in original|`
- Range: 0.0 (nothing redacted) to 1.0 (all PHI caught)
- For hackathon: use synthetic data with known PHI positions as ground truth

**P2 — Adversary Reconstruction Rate (adversarial)**

- What fraction of PHI the descrambler could infer from the redacted text
- `P2 = 1 - (|PHI entities descrambler recovered| / |total PHI entities|)`
- Range: 0.0 (adversary recovered everything) to 1.0 (adversary recovered nothing)
- This is the key signal: if the descrambler can reconstruct PHI, the scrambler failed

**Combined Privacy:**
`P = 0.5 * P1 + 0.5 * P2`

### Dimension B: Utility Score (U)

Measures how much clinically useful information was preserved:

**U1 — Semantic Preservation**

- Cosine similarity of sentence embeddings between original (with PHI masked) and redacted text
- Uses a medical embedding model (e.g., `all-MiniLM-L6-v2` or `BiomedBERT`)
- Measures whether medical meaning is retained

**U2 — Over-Redaction Penalty**

- `U2 = 1 - (|non-PHI tokens removed| / |total non-PHI tokens|)`
- Penalizes removing information that is NOT PHI
- If the scrambler removes a diagnosis or medication name (not PHI), score drops

**U3 — Task Completion (optional for MVP)**

- Send both original and redacted text to an LLM with the same clinical question
- Compare answers; if both produce the same clinical conclusion, utility is preserved

**Combined Utility:**
`U = 0.5 * U1 + 0.5 * U2` (add U3 post-hackathon)

### Combined Redaction Quality Score

```
Q = alpha * P + (1 - alpha) * U
```

Where `alpha = 0.7` (privacy-weighted, since the product promise is protection).

**Interpretation:**

- Q > 0.92: excellent redaction (safe + useful)
- Q 0.70-0.92: acceptable, needs minor improvement
- Q < 0.70: inadequate, loop back for refinement

### RL Reward Signals

- **Scrambler reward** = `U - lambda * (1 - P2)` — maximize utility, minimize adversary success
- **Descrambler reward** = `1 - P2` — maximize reconstruction (adversary wants to "win")
- This creates a **minimax game** where both improve, but the system is tuned so the scrambler converges to winning

---

## 3. Prerequisites to Establish

### P1: HIPAA 18 Safe Harbor Entity Taxonomy

Define a structured enum/config of all 18 identifier types:

1. Names, 2. Geographic data (below state), 3. Dates (except year) for ages >89, 4. Phone numbers, 5. Fax numbers, 6. Email addresses, 7. SSNs, 8. Medical record numbers, 9. Health plan beneficiary numbers, 10. Account numbers, 11. Certificate/license numbers, 12. Vehicle identifiers, 13. Device identifiers, 14. Web URLs, 15. IP addresses, 16. Biometric identifiers, 17. Full-face photos, 18. Any other unique identifying number

This must be codified as a structured config that all agents reference.

### P2: Synthetic Evaluation Dataset

Since real PHI cannot be used in development:

- Generate 20-50 synthetic clinical notes using an LLM (Gemini)
- Each note must contain **annotated PHI** with ground truth labels: `{"text": "John Smith", "type": "NAME", "start": 45, "end": 55}`
- Vary complexity: simple (single patient, few identifiers) to complex (multiple patients, cross-references, implicit identifiers)
- Store as JSON with both raw text and annotations

### P3: LangGraph State Schema

Define the shared state that flows between agents:

```python
class RedactionState(TypedDict):
    original_text: str
    redacted_text: str | None
    redaction_manifest: list[RedactionEntry]  # what was removed/replaced
    descrambler_findings: list[PHICandidate]  # what adversary found
    privacy_score: float | None
    utility_score: float | None
    combined_score: float | None
    iteration: int
    max_iterations: int
    scrambler_prompt: str
    descrambler_prompt: str
    supervisor_feedback: str | None
    converged: bool
```

### P4: Initial Prompt Templates (v0)

Three carefully engineered prompts — these are the starting point before RL refinement:

- **Scrambler v0**: system prompt defining the 18 HIPAA types, instructing minimal redaction with surrogate replacement
- **Descrambler v0**: system prompt instructing adversarial reconstruction from redacted text
- **Supervisor v0**: system prompt with scoring rubric and prompt-improvement instructions

### P5: Prompt Store + Versioning

A simple mechanism to track prompt evolution:

- Store prompts as versioned JSON files
- Each version records: prompt text, score achieved, iteration number
- The supervisor writes new prompt versions; agents load the latest

### P6: API and Dependencies

- `langgraph` for agent orchestration
- `langchain-google-genai` SDK for Gemini API
- `sentence-transformers` for embedding-based utility scoring
- A `.env` file for `GOOGLE_API_KEY`

---

## 4. LangGraph Flow (Detailed)

```mermaid
graph TD
    Start([Start]) --> LoadPrompts["Load latest prompts from store"]
    LoadPrompts --> ScrambleNode["Scrambler Agent: redact PHI"]
    ScrambleNode --> DescramblerNode["Descrambler Agent: attempt reconstruction"]
    DescramblerNode --> SupervisorNode["Supervisor Agent: score + evaluate"]
    SupervisorNode --> Decision{{"Q >= 0.92 OR max iterations?"}}
    Decision -->|"Yes"| OutputNode["Return redacted text + scores"]
    Decision -->|"No"| UpdatePrompts["Supervisor refines prompts"]
    UpdatePrompts --> ScrambleNode
```

**Convergence rules:**

- Exit if `Q >= 0.92` (good enough)
- Exit if `iteration >= max_iterations` (default 3 for hackathon)
- On exit, return the best-scoring redaction across all iterations

---

## 5. Self-Adaptive Prompting (RL-Lite for Hackathon)

Full RL is too heavy for a hackathon. Instead, use **few-shot prompt refinement**:

1. After each iteration, the supervisor identifies **what went wrong** (e.g., "scrambler missed date of birth in sentence 3" or "scrambler over-redacted medication names")
2. Supervisor generates a **specific instruction patch** (e.g., "Pay special attention to dates embedded in narrative text" or "Do NOT redact medication names unless they uniquely identify a patient")
3. The patch is appended to the agent's prompt for the next iteration
4. Over multiple runs (across different texts), accumulate the best patches into a **few-shot example bank**
5. Periodically, the supervisor consolidates patches into an improved base prompt

This is "RL-lite": the supervisor acts as both the reward function and the policy updater, using natural language instead of gradient updates.

---

## 6. Proposed File Structure

```
shadowAIBlackwall/
  docs/
    marketValidation.md          (existing)
  src/
    agents/
      scrambler.py               # Scrambler agent definition + prompt
      descrambler.py             # Descrambler agent definition + prompt
      supervisor.py              # Supervisor agent definition + scoring
    graph/
      state.py                   # RedactionState TypedDict + data models
      flow.py                    # LangGraph graph definition + edges
    scoring/
      privacy.py                 # Privacy scoring (P1, P2)
      utility.py                 # Utility scoring (U1, U2)
      combined.py                # Combined Q score
    prompts/
      store.py                   # Prompt versioning + loading
      v0/
        scrambler.txt            # Initial scrambler prompt
        descrambler.txt          # Initial descrambler prompt
        supervisor.txt           # Initial supervisor prompt
    data/
      synthetic/                 # Synthetic clinical notes with PHI annotations
        sample_01.json
        ...
    config.py                    # HIPAA taxonomy, scoring weights, constants
    main.py                      # Entry point
  requirements.txt
  .env.example
  README.md                     (existing, to be updated)
```

---

## 7. Key Design Decisions for Discussion

**A. Surrogate strategy**: Should the scrambler replace PHI with (a) generic placeholders like `[NAME_1]`, (b) plausible fake values like "Jane Doe", or (c) category-preserving surrogates like another realistic name? Option (c) preserves the most context but is harder to implement.

**B. Iteration budget**: For hackathon, suggest max 3 iterations per text. Post-hackathon, this can increase.

**C. Single-model vs multi-model**: All three agents use Gemini 3.1 Pro. For hackathon, use `gemini-3.1-pro` for scrambler/descrambler/supervisor consistency (speed and intelligence). Post-hackathon, consider local models for scrambler to avoid sending any PHI to API at all.

**D. The "PHI still goes to Gemini" problem**: In the current design, the scrambler receives raw PHI and sends it to the Gemini API. For hackathon this is acceptable with synthetic data. For production, the scrambler's NER component should run locally (e.g., Presidio or a local model), with only the redacted text going to cloud APIs.
