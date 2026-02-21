# Subagent Tasks: LangGraph Adversarial Redaction Engine

This document outlines the tasks required for the subagents to build the backend of the **shadowAIBlackwall** application, aligned with the `docs/broadInfraArchPlan.md`.

## Phase 1: Core Agent Implementation (COMPLETED)

- [x] Implement the Scrambler Agent.
- [x] Implement the Descrambler Agent.
- [x] Implement the Supervisor Agent.

## Phase 2: LangGraph Orchestration (COMPLETED)

- [x] Define Graph State (`RedactionState`).
- [x] Build the Workflow Loop.

### Task 1.1: Implement the Scrambler Agent

- [x] Ensure `backend/src/agents/scrambler.py` is fully implemented using Claude API.
- [x] Configure `structured_output` to produce both `redacted_text` and a `redaction_manifest` (what was changed and why).
- [x] Implement reading the `scrambler_prompt` from state or local prompt store.

### Task 1.2: Implement the Descrambler Agent

- [x] Ensure `backend/src/agents/descrambler.py` is fully implemented using Claude API.
- [x] Configure `structured_output` to produce `descrambler_findings` (suspected PHI and confidence scores).
- [x] Restrict input to strictly ONLY the `redacted_text` (no original document access).

### Task 1.3: Implement the Supervisor Agent

- [x] Implement `backend/src/agents/supervisor.py`.
- [x] Integrate the Scoring logic for P (Privacy) and U (Utility) to calculate Q score.
- [x] Implement the prompt-patching logic "RL-lite" where the supervisor provides a textual patch for the next iteration.

## Phase 3: Utilities and Scoring (COMPLETED)

- [x] Scoring Framework Implementation (P & U calculation).

### Task 3.1: Scoring Framework Implementation

- [x] Create `backend/src/scoring/privacy.py` (P1 and P2 calculation).
- [x] Create `backend/src/scoring/utility.py` (U1 and U2 calculation, requiring `sentence-transformers`).
- [x] Create `backend/src/scoring/combined.py` (Q score calculation).

## Phase 4: MVP Integration & Testing (FOR SUBAGENTS)

### Task 4.1: API Layer Setup

- [x] Create `backend/src/main.py`.
- [x] Implement a FastAPI application.
- [x] Create a `POST /api/redact` endpoint that accepts text, runs the LangGraph loop, and returns the final `RedactionState`. (Claimed by AntiGravity)

### Task 4.2: Prompt Versioning & Persistence (COMPLETED)

- [x] Update `backend/src/prompts/store.py` to allow writing prompts to disk. (Claimed by AntiGravity - DONE)
- [x] Ensure that when the Supervisor generates a patch, it gets appended to the version history of the Scrambler/Descrambler prompt files. (Claimed by AntiGravity - DONE)

### Task 4.3: Configuration and Data Dictionaries (COMPLETED - ARCHITECT)

- [x] Set up `backend/src/config.py` with 18 HIPAA Safe Harbor definitions and GDPR PII categories.
- [x] Subagents must inject these config constants into the prompt templates based on the payload (e.g., redact for HIPAA vs redact for GDPR). (Claimed by AntiGravity)

### Task 4.4: End-to-End Evaluation Script

- [x] Create `backend/scripts/evaluate.py`. (Claimed by AntiGravity - DONE)
- [x] Load the synthetic data from `sample_01.json`. (Claimed by AntiGravity - DONE)
- [x] Run the workflow synchronously and print out the progression of P, U, and Q scores across iterations. (Claimed by AntiGravity - DONE)
