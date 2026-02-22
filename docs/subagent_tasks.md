# Subagent Tasks: LangGraph Adversarial Redaction Engine

This document outlines the tasks required for the subagents to build the backend of the **shadowAIBlackwall** application, aligned with the `docs/broadInfraArchPlan.md`.

## Phase 1: Core Agent Implementation (COMPLETED)

- [x] Implement the Scrambler Agent.
- [x] Implement the Descrambler Agent.
- [x] Implement the Supervisor Agent.

## Phase 2: LangGraph Orchestration (COMPLETED)

- [x] Define Graph State (`RedactionState`).
- [x] Build the Workflow Loop.

## Phase 3: Utilities and Scoring (COMPLETED)

- [x] Scoring Framework Implementation (P & U calculation).
- [x] Sample Synthetic Data.

## Phase 4: MVP Integration & Testing (FOR SUBAGENTS)

### Task 4.1: API Layer Setup (COMPLETED)

- [x] Create `backend/src/main.py`.
- [x] Implement a FastAPI application.
- [x] Create a `POST /api/redact` endpoint.

### Task 4.2: Prompt Versioning & Persistence (COMPLETED)

- [x] Update `backend/src/prompts/store.py` to allow writing prompts to disk.

### Task 4.3: Configuration and Data Dictionaries (COMPLETED)

- [x] Set up `backend/src/config.py`.

### Task 4.4: End-to-End Evaluation Script (COMPLETED)

- [x] Create `backend/scripts/evaluate.py`.

## Phase 4.5: Backend Real-Time Streaming (NEW FOR FRONTEND)

To support the RoR frontend's animations and dynamic UI updates, the backend must stream state continuously.

### Task 4.5.1: Streaming Endpoint

- [x] Modify `backend/src/main.py` to add a WebSocket endpoint (`from fastapi import WebSocket`) at `/api/ws/redact`.
- [x] Connect the WebSocket to the `workflow.stream(initial_state)` generator.
- [x] For every yield from the LangGraph agents (Scrambler, Descrambler, Supervisor), `await websocket.send_json()` with the updated `RedactionState`.
- [x] **Crucially**, ensure the exact `p_score`, `u_score`, `q_score`, `redaction_manifest`, `descrambler_findings`, and `supervisor_feedback` are included in the streamed payloads so the frontend UI can animate them. (Claimed by AntiGravity)
