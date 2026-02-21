# Subagent Tasks: Ruby on Rails Frontend

This document is the **standalone source of truth** for building the **shadowAIBlackwall** frontend. You do not need to reference external architecture docs to complete these tasks.

## General Project Setup

- **Framework**: Ruby on Rails 7+
- **Commands**: `rails new frontend -T -c tailwind -j esbuild`
- **Theme**: Cyberpunk terminal (Neon blues, hot oranges, dark grays/blacks, glowing text, glassmorphism panels).
- **Communication Pattern**: The frontend will rely on Hotwire (Turbo Streams + Stimulus) or custom ActionCable WebSockets to stream real-time JSON payloads from the existing FastAPI backend (`POST /api/redact` streaming endpoint).

---

## Phase 5: Rails Scaffolding & Theme (Foundation) (COMPLETED)

**Objective**: Initialize the repository and configure the visual design language.

- [x] Run `rails new frontend -T -c tailwind -j esbuild` to create the project in `shadowAIBlackwall/frontend/`.
- [x] Configure `tailwind.config.js`:
  - [x] Add custom colors: `cyber-blue` (#00f3ff), `cyber-orange` (#ff4c00), `cyber-dark` (#0a0a0f), `panel-bg` (rgba(20,20,30,0.8)).
  - [x] Add custom animations (e.g., glitch, pulse, wave-wipe).
- [x] Create basic controllers and views:
  - [x] Generate `HomeController` with `index` action (for the intro animation).
  - [x] Generate `ArenaController` with `show` action (for the main interface).
- [x] Set up routing in `config/routes.rb` mapping `/` to `home#index` and `/arena` to `arena#show`.

---

## Phase 6: Intro Flow & Upload Modal (COMPLETED)

**Objective**: Build the immersive landing experience and initial user input gateway.

### Task 6.1: The Landing Page (REFINING)

- [x] **Visuals**: Full screen dark background. Center text element.
- [/] **Animation (JS/CSS)**: Rapid "scrambling" animation on load.
- [/] **Interaction**: Click to lock "BLACKWALL" with neon glow.
- [/] **Transition**: 1.0s delay -> "Black Tile Wave Wipe" grid animation (top-left to bottom-right).
- [ ] **Routing**: Redirect to `/arena` after wipe.

### Task 6.2: The Upload Modal (COMPLETED)

- [x] Ensure the `/arena` view loads hidden behind the finishing of the wave-wipe animation.
- [x] Build a fixed, z-index heavy "Upload Modal" that overlays the Arena background.
- [x] **Modal Content**:
  - [x] Cyberpunk styled container (glowing borders, glassmorphism).
  - [x] A file input (drag-and-drop or click to upload `.txt` files).
  - [x] A prominent "Use Default Demo File" button.
  - [x] A "Begin Redaction" (or arrow) submit button.
- [x] **Interaction**: When submitted, the modal fades out, revealing the Arena behind it, and a JS event is fired to initiate the websocket connection to the backend.

---

## Phase 7: The Arena UI Components (Static Layout) (COMPLETED)

**Objective**: Scaffold the 3-column cyberpunk layout for the LangGraph agents.

- [x] Setup a 3-column CSS Grid or Flexbox layout in `app/views/arena/show.html.erb` spanning 100vh and 100vw.

### Task 7.1: Left Column - Scrambler (Defender) (COMPLETED)

- [x] **Header**: "SCRAMBLER // DEFENDER" (styled in neon blue).
- [x] **Document View**: A scrollable container holding a Markdown renderer.
- [x] **Thinking Pane**: A bordered box below the document labeled "AGENT OUTPUT".
- [x] **Dynamic Prompt Bar**: A minimized bar at the bottom or side that can "pop out" via a Stimulus controller click event.

### Task 7.2: Middle Column (COMPLETED)

- [x] **Scoreboard**: Digital numerical counters for P, U, Q.
- [x] **Graph Container**: SVG element for D3.js.

---

## Phase 8: Complex Animations & Graph Dynamics (COMPLETED)

**Objective**: Bring the Arena to life with JavaScript.

### Task 8.1: Agent Network Graph (Middle Column) (COMPLETED)

- [x] Use `D3.js` to draw Scrambler, Descrambler, and Supervisor nodes.
- [x] **Dynamic Coloring**: Implement a transition utility that shifts colors based on `Q_score`.

### Task 8.2: Text Animations (Left & Right Columns) (REFINING)

- [ ] **Real-time Scrambling**: Implement a custom renderer or component that wraps specific words in a scrambling animation span.
- [ ] **Cracking Sync**: Sync the Descrambler's cracking animation with the backend's "best_q_score" progress.

---

## Phase 9: Real-Time Integration & Audio (COMPLETED)

**Objective**: Hook the UI up to the FastAPI backend and ElevenLabs audio.

### Task 9.1: WebSocket Data Binding (COMPLETED)

- [x] Implement a Stimulus controller (`arena_controller.js`) that opens a WebSocket connection to the Python FastAPI backend.
- [x] **State Mapping**: As JSON payloads stream in:
  - [x] Update the Leaderboard inner HTML (`p_score`, `u_score`, `q_score`).
  - [x] Send the `q_score` to the Network Graph logic (Task 8.1) to shift the colors globally.
  - [x] Render the `redacted_text` into the Left and Right column Markdown views.
  - [x] Append the Action strings and Manifest list items into the respective "Thinking Panes".
  - [x] Overwrite the Prompt Popouts with `scrambler_prompt` and `descrambler_prompt`.

### Task 9.2: ElevenLabs Audio Core (COMPLETED)

- [x] Add the ElevenLabs API call that triggers whenever the `supervisor_feedback` string updates.
- [x] **Visualization**: When audio plays, tie the Web Audio API analyzer to the "Audio Core" circle so it physically scales/pulses in time with the generated voice commentary.
