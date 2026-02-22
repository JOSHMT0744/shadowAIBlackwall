import { Controller } from "@hotwired/stimulus";

const DEVIL_CHARS = ["$", "!", "=", ";", "~", "-", ":", ","];
const DEVIL_SHADES = [
  "rgba(100, 70, 130, 0.75)",
  "rgba(120, 85, 150, 0.65)",
  "rgba(90, 60, 115, 0.85)",
  "rgba(140, 100, 170, 0.55)",
  "rgba(110, 75, 140, 0.70)",
  "rgba(80, 55, 105, 0.80)",
  "rgba(130, 90, 160, 0.60)",
  "rgba(95, 65, 120, 0.72)",
];

const DEVIL_RAW = [
  ".1............................1.",
  "11...........................11.",
  "111.........................111.",
  "1111.......................1111.",
  ".11111...................11111..",
  "..111111...............111111..",
  "...1111111..........1111111...",
  "....11111111111111111111111...",
  ".....1111111111111111111111...",
  "....111111111111111111111111..",
  "...1111111111111111111111111..",
  "..111111111111111111111111111.",
  ".1111111111111111111111111111.",
  ".11111111111111111111111111111",
  "111111111111111111111111111111",
  "111111111111111111111111111111",
  "11111..111111111111..111111111",
  "11111..111111111111..111111111",
  "111111111111111111111111111111",
  ".1111111111111111111111111111.",
  "..11111111111111111111111111..",
  "..1111111111111111111111111...",
  "...1111111111..11..11111111..",
  "...1111111111111111111111111..",
  "....11111111111111111111111...",
  ".....111111111111111111.......",
  "......1111111111111111........",
  "........11111111111...........",
  ".........1111111111............",
];

export default class extends Controller {
  static values = {
    dissolving: Boolean,
    laughing: Boolean
  };

  connect() {
    this.maxW = Math.max(...DEVIL_RAW.map(r => r.length));
    this.numRows = DEVIL_RAW.length;
    this.rng = this.seedRng(4207);
    this.render();
  }

  seedRng(seed) {
    let s = seed;
    return () => {
      s = (s * 16807 + 0) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  render() {
    this.element.innerHTML = "";
    this.element.style.display = "grid";
    this.element.style.gridTemplateColumns = `repeat(${this.maxW}, 10px)`;
    this.element.style.gridTemplateRows = `repeat(${this.numRows}, 14px)`;
    this.element.classList.add("select-none", "pointer-events-none");

    const jawCurve = Array.from({ length: this.maxW }, (_, c) => {
      const center = this.maxW / 2;
      const norm = (c - center) / center;
      return Math.floor(23 + 3 * (1 - norm * norm));
    });

    for (let r = 0; r < this.numRows; r++) {
      for (let c = 0; c < this.maxW; c++) {
        const cell = document.createElement("div");
        const isJaw = r >= jawCurve[c];
        const filled = DEVIL_RAW[r][c] === "1";
        
        cell.dataset.row = r;
        cell.dataset.col = c;
        cell.dataset.isJaw = isJaw;

        if (filled) {
          const t = c / this.maxW;
          if (t < 0.42 + this.rng() * 0.18) {
            cell.style.backgroundColor = DEVIL_SHADES[Math.floor(this.rng() * DEVIL_SHADES.length)];
          } else {
            cell.innerText = DEVIL_CHARS[Math.floor(this.rng() * DEVIL_CHARS.length)];
            cell.style.color = `rgba(168, 140, 196, ${0.3 + this.rng() * 0.25})`;
            cell.style.fontSize = "10px";
            cell.classList.add("font-mono", "flex", "items-center", "justify-center");
          }
        } else {
          // Check neighbors
          let adj = false;
          for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < this.numRows && nc >= 0 && nc < this.maxW && DEVIL_RAW[nr][nc] === "1") {
              adj = true; break;
            }
          }
          if (adj && this.rng() < 0.08) {
            const t = c / this.maxW;
            if (t < 0.45 + this.rng() * 0.15) {
              cell.style.backgroundColor = DEVIL_SHADES[Math.floor(this.rng() * DEVIL_SHADES.length)];
            } else {
              cell.innerText = DEVIL_CHARS[Math.floor(this.rng() * DEVIL_CHARS.length)];
              cell.style.color = `rgba(168, 140, 196, ${0.2 + this.rng() * 0.15})`;
              cell.style.fontSize = "10px";
              cell.classList.add("font-mono", "flex", "items-center", "justify-center");
            }
          }
        }
        this.element.appendChild(cell);
      }
    }
    this.updateAnimations();
  }

  dissolvingValueChanged() { this.updateAnimations(); }
  laughingValueChanged() { this.updateAnimations(); }

  updateAnimations() {
    const cells = Array.from(this.element.children);
    cells.forEach(cell => {
      const r = parseInt(cell.dataset.row);
      const c = parseInt(cell.dataset.col);
      const isJaw = cell.dataset.isJaw === "true";

      if (this.dissolvingValue) {
        const dissolveDelay = r * 35 + Math.abs(c - this.maxW / 2) * 4;
        const jawOpen = isJaw ? "devilJawScream 0.6s ease-out forwards" : "";
        const dissolveAnim = `devilDissolve 0.4s ease-in ${dissolveDelay}ms forwards`;
        cell.style.animation = jawOpen ? `${jawOpen}, ${dissolveAnim}` : dissolveAnim;
      } else if (this.laughingValue && isJaw) {
        cell.style.animation = "devilLaugh 1.2s ease-in-out infinite";
      } else {
        cell.style.animation = "none";
      }
    });
  }
}
