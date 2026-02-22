# shadowAIBlackwall Frontend Architecture

## System Overview

The frontend is a Ruby on Rails application acting as the master interface for the Adversarial Redaction Engine. It features a heavy "cyberpunk terminal agent AI network" theme with dynamic animations and real-time streaming updates from the backend LangGraph.

## Core User Flow

1. **Landing Page**: Displays a full-screen scrambling text animation. Clicking the text reveals "BLACKWALL" (locked with neon glow).
2. **Transition**: 1 second later, a "black tile wave wipe" (top-left to bottom-right) clears the screen into the main interface. This uses a grid of vanishing tiles for a high-tech feel.
3. **Upload Modal**: A cyberpunk-themed popup prompts the user to upload a `.txt` or select the "Default Demo File". A continuing arrow button transitions to the Arena.
4. **Main Interface (The Arena)**: Three-column layout displaying the real-time agent execution of the LangGraph.

## The Arena Interface Layout

### Left Column: Scrambler (Defender)

- **Document View**: Markdown renderer displaying the document. Sensitive information is rendered with a **real-time scrambling animation** (shuffling characters) until finalized.
- **Thinking Pane**: Streaming terminal area underneath showing actions, reasoning, and identified entities.
- **Dynamic Prompt Bar**: A popout or expanding section showing the current version of the Scrambler's system prompt (which evolves).

### Middle Column: Supervisor & Network Graph

- **Scoreboard**: Neon/Cyberpunk counters showing the Privacy (P), Utility (U), and Combined (Q) scores. Displays who is "winning".
- **Network Graph**: A dynamic D3.js or Three.js node graph representing the 3 agents.
  - Uses color gradients (Orange vs Blue) to represent dominance. The percentage color of the graph shifts in real-time based on the Q score.
- **The Core (Audio)**: A central pulsing Blue/Orange circle synced to audio playback.
  - **ElevenLabs Integration**: Generates dynamic "commentary" audio on what the agents are doing (e.g., "The Scrambler has hidden 5 identities... The Descrambler is pushing back.").

### Right Column: Descrambler (Adversary)

- **Document View**: PDF or Markdown renderer showing the obfuscated document from the adversary's perspective.
- **Animations**: "Cracking" or "Highlighting" animations specifically on the text where the Descrambler is guessing PHI with high confidence.
- **Thinking Pane**: Streaming text area underneath showing the Descrambler's findings list and confidence scores.
- **Dynamic Prompt Bar**: Popout showing the Descrambler's evolving instructions.

## Technology Stack

- **Framework**: Ruby on Rails 7+ (Hotwire, Turbo, Stimulus).
- **Styling**: TailwindCSS with custom cyberpunk neon color palettes, text-glitch CSS animations, and glassmorphism.
- **Real-time Comms**: ActionCable (WebSockets) connecting the Rails frontend to the FastAPI backend.
- **Animations/Graphs**:
  - `framer-motion` or GSAP for the wipe transitions and text scrambles.
  - `D3.js` or `cytoscape.js` for the animated agent network graph.
- **Audio Integration**: ElevenLabs API fetching TTS audio streams triggered by the Supervisor's state updates in LangGraph.

## Backend Interoperability Requirements

The FastAPI backend (`main.py`) must be upgraded from synchronous `POST /api/redact` to a Streaming Endpoint (WebSockets or Server-Sent Events). It must continuously push `RedactionState` updates mid-iteration so the Rails ActionCable server can broadcast them to the frontend UI components.
