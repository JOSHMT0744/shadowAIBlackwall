# shadowAIBlackwall: Technical Architecture

## 1. Executive Summary
shadowAIBlackwall is an agentic AI security system designed to obfuscate sensitive and confidential information from documents without compromising their semantic integrity. The system employs an Adversarial Reinforcement Learning (ARL) framework using LangGraph, where two primary agents—the **Redactor** and the **Evaluator**—compete and co-evolve, overseen by a **Supervisor** agent.

## 2. Agentic Framework (LangGraph)

The backend is built on LangGraph to manage stateful, multi-agent workflows.

### 2.1 The Redactor (The Scrambler)
*   **Primary Goal:** Redact sensitive information using the least amount of obfuscation possible while ensuring an adversary cannot reconstruct the original data.
*   **Operational Constraints:**
    *   Maintain the document's original meaning and flow.
    *   Minimize "Information Loss" (semantic drift).
*   **Self-Modification:** The Redactor analyzes feedback from the Supervisor and the Evaluator's performance to modify its own redaction strategies, prompts, and logic.

### 2.2 The Evaluator (The Unscrabler)
*   **Primary Goal:** Reconstruct or "guess" the redacted/confidential information from the obfuscated document.
*   **Role:** Acts as the "Good Adversary."
*   **Intelligence Metric:** Success is measured by the accuracy of its guesses against the ground truth.
*   **Self-Modification:** The Evaluator improves its inference capabilities by analyzing patterns in the Redactor’s output and refining its own reconstruction algorithms.

### 2.3 The Supervisor
*   **Primary Goal:** Ensure both agents adhere to the "rules of engagement" and maintain a balanced competitive environment.
*   **Responsibilities:**
    *   Score the Redactor based on the Evaluator's failure and information retention.
    *   Score the Evaluator based on guess accuracy.
    *   Validate that self-modifications do not introduce hallucinations or break system constraints.
    *   Prevent one agent from drastically outpacing the other, ensuring continuous co-evolution.

## 3. Adversarial Reinforcement Learning (ARL)

The system utilizes an iterative feedback loop where agent performance dictates architectural and prompt-level refinements.

### 3.1 The Optimization Loop
1.  **Input:** A sensitive document + Confidential Data Map.
2.  **Redaction:** Redactor produces an obfuscated version.
3.  **Adversarial Test:** Evaluator attempts to extract confidential data.
4.  **Scoring:**
    *   **Redactor Score ($S_R$):** $S_R = \alpha(	ext{Semantic Similarity}) - \beta(	ext{Redaction Volume}) - \gamma(	ext{Evaluator Success Rate})$
    *   **Evaluator Score ($S_E$):** $S_E = \delta(	ext{Guess Accuracy})$
5.  **Evolution:** Based on scores, agents propose updates to their internal prompts or Python logic.
6.  **Supervisor Audit:** Supervisor approves/rejects modifications.

### 3.2 Information Loss Calculation
Information loss is measured using:
*   **Embedding Distance:** Cosine similarity between original and redacted document embeddings.
*   **LLM Evaluation:** A secondary check to ensure core arguments/narratives of the document remain intact.

## 4. Agent Self-Modification Protocols

The system supports iterative self-improvement through prompt and logic refinement.

### 4.1 Prompt Evolution
*   **Strategy Analysis:** After each document processing run, the Redactor and Evaluator generate a "Self-Refection" log detailing why certain decisions were made.
*   **Supervisor Validation:** The Supervisor compares the "Self-Reflection" with the performance score. If the score is low, it triggers a "Prompt Rewrite" task.
*   **Candidate Generation:** The agent proposes three candidate prompt variations.
*   **Simulation:** The Supervisor tests these candidates on a validation set. The prompt yielding the best score is promoted to "Production" state.

### 4.2 Logic and Code Modification
*   **Tool Usage:** Agents can propose new tools or modifications to existing Python functions (e.g., regex patterns, NLP models) for better redaction or reconstruction.
*   **Audit Trail:** Every code modification is logged by the Supervisor, ensuring that changes do not introduce security vulnerabilities or deviate from the core mission.

## 5. Technical Stack

*   **Frontend:** Next.js (Dashboard for monitoring agent evolution and document processing).
*   **Backend:** LangGraph / LangChain (Python).
*   **LLM Orchestration:** OpenAI/Anthropic (via LangChain).
*   **Self-Modification Layer:** Dynamic code execution with sandboxing for agent-driven logic updates.

## 5. Security & Safety
*   **Isolation:** Agent self-modifications are performed in a controlled environment to prevent privilege escalation.
*   **Human-in-the-loop (Optional):** Supervisor logs all self-modifications for auditability.
