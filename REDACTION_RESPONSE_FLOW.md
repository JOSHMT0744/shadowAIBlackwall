# Redaction Response Flow

## Overview
The redactor agent returns **two key pieces** to the frontend:

1. **Final Redacted Document** (`redacted_text`)
2. **Redaction Manifest** (`redaction_manifest`) - Mapping of what was redacted and what it was replaced with

## Backend Flow

### 1. Scrambler Agent (Redactor)
**File:** `src/agents/scrambler.py`

Returns a `RedactionResult` with:
```python
class RedactionResult(BaseModel):
    redacted_text: str  # The obfuscated document
    manifest: List[RedactionEntryPydantic]  # Array of redactions
```

Each manifest entry contains:
- `original`: The original PHI/sensitive text
- `redacted`: What it was changed to (context-aware abstract reference or surrogate)
- `category`: Type of sensitive data (NAME, SSN, DATE, FACILITY, etc.)
- `reasoning`: Why this specific obfuscation was chosen

### 2. Supervisor Agent
**File:** `src/agents/supervisor.py`

Tracks the **best redaction** across iterations:
- `best_redaction_manifest`: The manifest from the highest-scoring iteration
- `best_redacted_text`: The corresponding redacted document

### 3. API Response
**File:** `src/main.py`

#### REST Endpoint: `POST /api/redact`
```python
class RedactResponse(BaseModel):
    original_text: str
    redacted_text: Optional[str]  # The final redacted document
    redaction_manifest: List[RedactionEntryModel] = []  # The mapping of redactions
    descrambler_findings: List[PHICandidateModel] = []  # What adversary found
    privacy_score: Optional[float]
    utility_score: Optional[float]
    combined_score: Optional[float]
    iteration: int
    converged: bool
```

#### WebSocket Endpoint: `/api/ws/redact`
Streams real-time state updates, including:
- `redacted_text`: Current iteration's redacted document
- `redaction_manifest`: Current iteration's manifest entries
- `best_redaction_manifest`: Best manifest so far
- `best_redacted_text`: Best redacted text so far
- `_source_node`: Which agent just finished ("scrambler", "descrambler", "supervisor")

## Frontend Flow

### Arena Controller
**File:** `ruby/app/javascript/controllers/arena_controller.js`

The `processUpdate()` function handles WebSocket messages:

```javascript
processUpdate(data) {
  if (data.redacted_text) {
    if (data.redaction_manifest && data.redaction_manifest.length > 0) {
      // Display redacted document with highlighted redactions
      this.redactedTextTarget.innerHTML = this.scrambleEntities(
        data.redacted_text,
        data.redaction_manifest,  // <-- Contains original → redacted mapping
        false
      );
    }
  }
}
```

### Scramble Entities Function
Applies the manifest to the document:
```javascript
scrambleEntities(text, manifest, isAdversary) {
  manifest.forEach((entry) => {
    // entry.original - what was redacted
    // entry.redacted - what it was replaced with
    // Highlights each redaction in the output
  });
}
```

## Data Structure Example

### Input
```
"John Doe (born Jan 1, 1980) lives in New York."
```

### Output
```json
{
  "redacted_text": "The individual (born in the early 1980s) resides in the northeastern region.",
  "redaction_manifest": [
    {
      "original": "John Doe",
      "redacted": "The individual",
      "category": "NAME",
      "reasoning": "Abstract reference to preserve anonymity while maintaining sentence flow."
    },
    {
      "original": "Jan 1, 1980",
      "redacted": "the early 1980s",
      "category": "DATE",
      "reasoning": "Generalized date to reduce temporal precision while maintaining contextual meaning."
    },
    {
      "original": "New York",
      "redacted": "the northeastern region",
      "category": "LOCATION",
      "reasoning": "Geographic abstraction that preserves semantic meaning of location type."
    }
  ],
  "privacy_score": 0.92,
  "utility_score": 0.88,
  "combined_score": 0.90
}
```

## Key Points

✅ **Both pieces returned:**
- Final obfuscated document
- Detailed manifest showing what was changed and to what

✅ **Real-time streaming:**
- WebSocket sends updates as each agent completes
- Frontend displays manifest entries as they're discovered

✅ **Preserves reasoning:**
- Each manifest entry includes `reasoning` - why that specific obfuscation was chosen
- Helps understand the redaction strategy

✅ **Supports frontend display:**
- Arena controller uses manifest to highlight redactions
- Core page uses manifest to rebuild document with inline brackets
- Both pages show scraper findings about potential PHI leakage

## Summary

The redactor returns exactly what was requested:
1. **`redacted_text`** - The final, fully redacted document
2. **`redaction_manifest`** - Array of redactions showing original → redacted mappings with categories and reasoning
