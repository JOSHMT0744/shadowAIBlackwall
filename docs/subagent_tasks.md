# Subagent Tasks: Backend Development

This document outlines the tasks required for the subagents to build the backend of the **shadowAIBlackwall** application. The backend is an Adversarial Reinforcement Learning (ARL) framework built with LangGraph and the Claude API.

## Phase 1: Core Agent Implementation

### Task 1.1: Implement the Redactor Agent

- [x] Create `backend/src/agents/redactor.py`.
- [x] Implement a LangChain `ChatAnthropic` runnable using Claude API.
- [x] Define the base prompt instructing the Redactor to obfuscate data with minimal information loss.
- [x] Structure the output using Pydantic to ensure it returns cleanly formatted redacted text.

### Task 1.2: Implement the Evaluator Agent

- [x] Create `backend/src/agents/evaluator.py`.
- [x] Implement a LangChain `ChatAnthropic` runnable.
- [x] Define the base prompt instructing the Evaluator to play the role of an adversary trying to guess obfuscated information.
- [x] Structure the output using Pydantic (e.g., a structured list of guessed values).

### Task 1.3: Implement the Supervisor Agent

- [ ] Create `backend/src/agents/supervisor.py`.
- [ ] Implement the scoring logic for both agents based on the adversarial results.
- [ ] Create the logic to prompt the Redactor/Evaluator for a "self-reflection" and "prompt rewrite" when scores are low.
- [ ] Implement a mechanism to store and load the evolving prompts.

## Phase 2: LangGraph Orchestration

### Task 2.1: Define Graph State

- [ ] Create `backend/src/graph/state.py`.
- [ ] Define a `TypedDict` or Pydantic model `AgentEvolutionState` that stores the original doc, map, redacted doc, guesses, scores, and messages.

### Task 2.2: Build the Workflow

- [ ] Create `backend/src/graph/workflow.py`.
- [ ] Initialize the `StateGraph`.
- [ ] Add the Redactor, Evaluator, and Supervisor nodes.
- [ ] Define the edges establishing the adversarial turn-based loop (Redactor -> Evaluator -> Supervisor).
- [ ] Implement conditional edges from the Supervisor to handle the self-modification loop (whether to iterate or end).

## Phase 3: Utilities and Tooling

### Task 3.1: Scoring & Metrics Utilities

- [ ] Create `backend/src/utils/metrics.py`.
- [ ] Implement an information loss metric (e.g., using a lightweight HuggingFace embedding model for cosine similarity).
- [ ] Implement a redaction accuracy metric (comparing Evaluator guesses against the true confidential map).

### Task 3.2: Local Execution & Testing

- [ ] Update `backend/main.py` or create a Jupyter notebook to run tests.
- [ ] Write integration tests for a full round of the LangGraph execution using dummy API keys or a mocked LLM.

---

**Note for Subagents**:

- Ensure all code strictly uses the Anthropic Claude API for LLM integrations.
- Focus on robust Pydantic parsing for inter-agent communication boundaries.
- Adhere to the architecture defined in `docs/backend_architecture.md`.
