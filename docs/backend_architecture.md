# shadowAIBlackwall Backend Architecture

## System Overview

The backend is fundamentally an agentic Adversarial Reinforcement Learning (ARL) framework powered by LangGraph. It features three interacting LLM agents (powered by the Claude API) operating over a shared state to process sensitive documents:

1. **Redactor**: Obfuscates sensitive information while preserving overall semantic meaning.
2. **Evaluator (Unscrabbler)**: Attempts to uncover the redacted sensitive information.
3. **Supervisor**: Validates the workflow, scores the adversarial agents, and oversees their self-modification/prompt-evolution routines.

## Component Architecture

### 1. LangGraph State (`AgentEvolutionState`)

The core state object passed between nodes in the graph includes:

- `original_document`: (str) The original text containing sensitive data.
- `confidential_data_map`: (dict) Ground truth of what needs to be hidden.
- `redacted_document`: (str) Output from the Redactor.
- `evaluator_guesses`: (dict) Output from the Evaluator trying to reconstruct the map.
- `redactor_score`: (float) Reward signal for Redactor.
- `evaluator_score`: (float) Reward signal for Evaluator.
- `messages`: List of agent reflections and intermediate reasoning steps.

### 2. The Nodes (Agents)

#### Node A: Redactor

- **Input**: `original_document`, `confidential_data_map` (for training/evolution only, not during blind execution), `messages`.
- **Tools**: Redaction Utils (regex, NER masking, text rewriting).
- **Execution**: Outputs `redacted_document`.
- **Self-Optimization Target**: Maximize `redactor_score`. Needs to balance minimum redactions with maximum confusion for the Evaluator.

#### Node B: Evaluator

- **Input**: `redacted_document`, `messages`.
- **Tools**: Context analysis, external knowledge retrieval (optional, if simulating a capable adversary).
- **Execution**: Outputs `evaluator_guesses`.
- **Self-Optimization Target**: Maximize `evaluator_score`.

#### Node C: Supervisor

- **Input**: Entire state.
- **Execution**:
  - Calculates `redactor_score` (Function of semantic similarity minus Evaluator accuracy).
  - Calculates `evaluator_score` (Function of guess accuracy).
  - Prompts agents to generate "Self-Reflection" and propose new base prompts if their scores fall below a threshold.
  - Updates the active prompts for the next epoch.

### 3. The LangGraph Workflow (Edges)

1. **START** -> **Redactor**
2. **Redactor** -> **Evaluator**
3. **Evaluator** -> **Supervisor**
4. **Supervisor** -> **END** (if training constraints met or document finished) OR back to **START** (if running a multi-epoch self-improvement loop).

## Technology Stack

- **Framework**: LangChain & LangGraph
- **LLM Provider**: Anthropic Claude API (`claude-3-5-sonnet-20241022` or `claude-3-opus-20240229`)
- **Data Models**: Pydantic for structured outputs (e.g., parsing the `evaluator_guesses`).
- **Metrics**: Cosine similarity using a lightweight embedding model (e.g., HuggingFace embeddings via LangChain) for measuring Information Loss.

## Self-Modification Mechanism

The self-modification is implemented by dynamically loading the agent prompts from a persistent store (e.g., a local JSON file or SQLite DB). When the Supervisor approves a prompt modification:

1. It overwrites the agent's prompt in the store.
2. The LangChain runnable is re-initialized with the new prompt on the next graph execution.
