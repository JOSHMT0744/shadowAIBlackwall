# shadowAIBlackwall

An agentic AI security obfuscator designed to redact sensitive information from documents without losing meaning.

## Project Overview
shadowAIBlackwall uses an adversarial multi-agent system built on **LangGraph** to automate the redaction and verification process. The system consists of three primary agents:
- **Redactor (The Scrambler):** Obfuscates sensitive data with minimal information loss.
- **Evaluator (The Descrambler):** Attempts to reconstruct redacted information as an adversary.
- **Supervisor:** Orchestrates the competition and ensures both agents improve through self-modification and reinforcement learning.

## Technical Documentation
For a detailed breakdown of the system architecture, agent roles, and adversarial reinforcement learning loop, please refer to:
- [ARCHITECTURE.md](./ARCHITECTURE.md)

## Tech Stack
- **Frontend:** Next.js
- **Backend:** LangGraph (Python)
- **Frameworks:** LangChain, OpenAI/Anthropic SDKs