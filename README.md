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