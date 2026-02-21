# shadowAIBlackwall Backend Architecture

## System Overview

The backend is fundamentally an agentic Adversarial Reinforcement Learning (ARL) framework powered by LangGraph. It features three interacting LLM agents operating over a shared state to process sensitive clinical texts:

1. **Scrambler (Defender)**: Obfuscates HIPAA PHI from the document with realistic plausible surrogates or generalizations to minimize information loss.
2. **Descrambler (Adversary)**: Attempts to uncover and reconstruct the redacted sensitive information from the scrubbed text alone.
3. **Supervisor**: Scores the redaction quality using a combined Privacy (P) and Utility (U) metric, and oversees the prompt-evolution routines.

## Component Architecture

### 1. LangGraph State (`RedactionState`)

The core state object passed between nodes in the graph includes:

- `original_text`: (str) The raw clinical text.
- `redacted_text`: (str) Output from the Scrambler.
- `redaction_manifest`: (list) What the Scrambler changed, why, and the HIPAA category.
- `descrambler_findings`: (list) Suspected PHI found by the Descrambler.
- `privacy_score`: (float) P1 (Entity Recall) + P2 (Adversary Reconstruction Rate).
- `utility_score`: (float) U1 (Semantic Preservation) + U2 (Over-Redaction Penalty).
- `combined_score`: (float) `Q = alpha * P + (1 - alpha) * U`.
- `iteration`: (int) Current iteration count.
- `max_iterations`: (int) Maximum loops allowed.
- `scrambler_prompt`: (str) Current scrambler instructions.
- `descrambler_prompt`: (str) Current descrambler instructions.
- `supervisor_feedback`: (str) Feedback patch for self-adaptation.
- `converged`: (bool) If Q >= 0.92 or max iterations reached.

### 2. The Nodes (Agents)

#### Node A: Scrambler

- **Input**: `original_text`, `scrambler_prompt`.
- **Execution**: Outputs `redacted_text` and a `redaction_manifest`.
- **Objective**: Minimize information loss while removing all PHI.

#### Node B: Descrambler

- **Input**: `redacted_text` only, `descrambler_prompt`.
- **Execution**: Outputs `descrambler_findings` with confidence scores.
- **Objective**: Reconstruct as much PHI as possible.

#### Node C: Supervisor

- **Input**: Entire state.
- **Execution**:
  - Calculates `privacy_score` based on ground truth / NER vs Descrambler success.
  - Calculates `utility_score` based on embedding similarity and over-redaction penalty.
  - Combines into `combined_score` (Target: >= 0.92).
  - Prompts agents for "Self-Reflection" (RL-lite) via prompt patches if not converged.
  - Sets `converged` flag.

### 3. The LangGraph Workflow (Edges)

1. **START** -> Load Prompts -> **Scrambler**
2. **Scrambler** -> **Descrambler**
3. **Descrambler** -> **Supervisor**
4. **Supervisor** -> **END** (if `converged` is true) OR **Supervisor** (update prompts) -> **Scrambler**.

## Scoring Math

- **P1** = `|PHI redacted| / |Total PHI|`
- **P2** = `1 - (|PHI reconstructed| / |Total PHI|)`
- **P** = `0.5 * P1 + 0.5 * P2`
- **U1** = `Cosine Similarity(original, redacted)`
- **U2** = `1 - (|non-PHI removed| / |total non-PHI|)`
- **U** = `0.5 * U1 + 0.5 * U2`
- **Q** = `0.7 * P + 0.3 * U`

## Technology Stack

- **Framework**: LangChain & LangGraph
- **LLM Provider**: Google Gemini API (`gemini-3.1-pro`)
- **Data Models**: Pydantic for structural parsing of manifests and findings.
- **Metrics**: `sentence-transformers` for semantic preservation.
