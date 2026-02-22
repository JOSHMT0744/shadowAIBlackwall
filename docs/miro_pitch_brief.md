# Shadow AI Blackwall: Technical Pitch Brief

This document outlines the end-to-end architecture of **Shadow AI Blackwall**, a next-generation adversarial redaction engine. Use this structured data in Miro's AI features to generate whiteboards, flowcharts, and slide decks.

---

## 1. Executive Summary

**Problem:** Healthcare organizations leak $4.63M+ annually due to "Shadow AI" (employees pasting PHI into public LLMs).
**Solution:** A local-first, multi-agent firewall that use Adversarial Reinforcement Learning (ARL) to mathematically prove a document is safe before it leaves the network.

---

## 2. Core Architecture: The ARL Loop

Shadow AI uses **LangGraph** to coordinate three distinct AI agents in a competitive game:

| Agent           | Role      | Responsibility                                                 |
| :-------------- | :-------- | :------------------------------------------------------------- |
| **Scrambler**   | Defender  | Replaces PHI (Names, DOB, SSN) with realistic surrogates.      |
| **Descrambler** | Adversary | Attempts to "crack" the redaction and guess the original data. |
| **Supervisor**  | Referee   | Scores Privacy (P) and Utility (U). Controls loop convergence. |

### The Workflow Diagram

```mermaid
graph LR
    Input[Raw PHI Text] --> S[Scrambler]
    S --> R[Redacted Text]
    R --> D[Descrambler]
    D --> F[Findings]
    F --> SV[Supervisor]
    SV -->|Audit Success| Solana[Solana PoR Hash]
    SV -->|Billing| Paid[Paid.ai Invoice]
    SV -->|Optimization| Mem0[(Mem0 Experience)]
    Mem0 --> DSPy[DSPy GEPA Optimizer]
    DSPy -->|New Prompt| S
```

---

## 3. The Advanced Optimization Layer

Unlike static redactors, Shadow AI evolves. Every failure makes the system stronger.

1.  **Mem0 (Micro-Memory):** Every time the Descrambler "wins" by uncovering data, the Supervisor stores that failure as a "memory" in Mem0.
2.  **DSPy GEPA (Prompt Evolution):** We use **GEPA (Generalized Electronic Product Agent)** style reflective optimization via DSPy.
    - It retrieves past mistakes from Mem0.
    - It reflectively rewrites the Scrambler’s system code to block those specific leak vectors in the next round.
    - **Result:** A self-healing firewall that adapts to new LLM "jailbreaks" and linguistic slips.

---

## 4. Ecosystem Integrations

### 🟢 Solana: The Trust Layer

- **Feature:** Immutable Audit Trail.
- **Execution:** For every safe document, a `Proof of Redaction (PoR) Hash` is written to a Solana smart contract using the **SPL Memo Program**.
- **Value:** 100% cryptographic proof for HIPAA/GDPR auditors that cannot be altered or deleted.

### 🟡 Paid.ai: The Revenue Layer

- **Feature:** Outcome-Based Billing.
- **Execution:** We don't bill per token; we bill per **Leak Prevented**.
- **Value:** Direct ROI visualization. _"This document had 3 SSNs; Shadow AI blocked them, saving $450k in potential fines. Cost: $0.75."_

### 🔵 Miro: The Visual Layer

- **Feature:** Living Mission Control.
- **Execution:** Python scripts hit the Miro REST API to live-draw the agents’ choices on a shared whiteboard.
- **Value:** Compliance officers see the AI "defending" the data in real-time.

---

## 5. Miro Visualization Ideas for the Pitch

- **Slide 1:** A "Wall" (Blackwall) sitting between a Hospital Building icon and a Cloud LLM icon.
- **Slide 2:** The "Inner Workings" showing the Scrambler and Descrambler in a boxing ring (Adversarial).
- **Slide 3:** The "Solana Ledger" showing a list of immutable hashes and transaction signatures.
- **Slide 4:** The "Paid.ai Dashboard" showing a $99% gross margin on AI safety services.

---

## 6. Technical Stack

- **Framework:** LangGraph / LangChain
- **Models:** Gemini 2.5 Pro (Inference), Gemini Embedding (Memory)
- **Optimization:** DSPy (GEPA) / Mem0
- **Blockchain:** Solana (Devnet / Mainnet)
- **Monetization:** Paid.ai
- **Visualization:** Miro v2 API
