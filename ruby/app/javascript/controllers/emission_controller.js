import { Controller } from "@hotwired/stimulus";

const ROLE_NAMES = ["SUPERVISOR", "REDACTOR", "DAEMON"];
const EM_MUTATE_COLOR = "rgb(163,230,53)";
const EM_SETTLED_COLOR = "rgb(250,250,250)";
const EM_ANIM_MS = 320;
const EM_FADE_MS = 400;
const EM_COL_STAGGER = 25;
const EM_MUTATE_STAGGER = 50;
const EM_NUM_COLS = 20;

const EM_SECTION_COLORS = [
  "#ef4444", "#3b82f6", "#22c55e", "#eab308", "#a855f7"
];
const EM_SECTION_NAMES = ["HELIX_A", "HELIX_B", "HELIX_C", "HELIX_D", "HELIX_E"];
const EM_SECTION_CODES = [14, 27, 33, 8, 41];
const EM_SECTION_LABELS = ["Sequenced", "Encoded", "Spliced", "Bonded", "Paired"];
const EM_SECTION_PROMPTS = [
  "Analyze the upstream regulatory region for transcription factor binding motifs and predict expression under oxidative stress conditions...",
  "Cross-reference the variant call set against ClinVar entries with pathogenic significance and flag novel missense mutations in exon 4...",
  "Generate a codon-optimized sequence for mammalian expression, ensuring GC content between 45-65% while preserving native splice signals...",
  "Simulate protein folding dynamics for the mutant isoform at 310K and compare RMSD trajectories against the wild-type crystal structure...",
  "Map the epigenetic landscape across the CpG island cluster and identify differentially methylated regions between treated and control cohorts...",
];

const EM_SECTIONS = [[0,1,2,3], [4,5,6,7], [8,9,10,11], [12,13,14,15], [16,17,18,19]];

export default class extends Controller {
  static targets = ["svg", "roleButton", "sectionName", "sectionCode", "sectionLabel", "sectionPrompt"];
  static values = { selected: Number };

  connect() {
    this.displayIdx = 0;
    this.mutated = new Set();
    this.fading = new Set();
    this.hovered = null;
    this.roleCols = ROLE_NAMES.map((_, i) => this.generateCols((i + 1) * 7919));
    this.render();
  }

  generateCols(seed) {
    let s = seed;
    const rng = () => {
      s = (s * 16807 + 0) % 2147483647;
      return (s - 1) / 2147483646;
    };
    return Array.from({ length: EM_NUM_COLS }, () => ({
      w: Math.floor(rng() * 37) + 8,
      side: rng() > 0.5 ? "top" : "bottom"
    }));
  }

  render() {
    this.svgTarget.innerHTML = "";
    const cols = this.roleCols[this.displayIdx];
    let x = 0;
    const half = 50;
    
    cols.forEach((col, i) => {
      const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      const sectionIdx = EM_SECTIONS.findIndex(s => s.includes(i));
      
      rect.setAttribute("x", x);
      rect.setAttribute("y", col.side === "bottom" ? half : 0);
      rect.setAttribute("width", col.w);
      rect.setAttribute("height", half);
      rect.setAttribute("data-section", sectionIdx);
      rect.setAttribute("data-col-idx", i);
      rect.style.fill = "white";
      rect.style.transition = "fill 200ms ease, opacity 320ms ease, transform 320ms ease";
      
      rect.addEventListener("mouseenter", () => this.hover(sectionIdx));
      rect.addEventListener("mouseleave", () => this.unhover());
      
      this.svgTarget.appendChild(rect);
      x += col.w;
    });
    
    this.svgTarget.setAttribute("viewBox", `0 0 ${x} 100`);
    this.updateColors();
  }

  hover(idx) {
    this.hovered = idx;
    this.updateColors();
    this.updateSectionInfo(idx);
  }

  unhover() {
    this.hovered = null;
    this.updateColors();
  }

  updateColors() {
    const rects = Array.from(this.svgTarget.children);
    rects.forEach(rect => {
      const s = parseInt(rect.dataset.section);
      if (this.mutated.has(s)) {
        rect.style.fill = (this.hovered === s) ? EM_SECTION_COLORS[s] : EM_SETTLED_COLOR;
      } else {
        rect.style.fill = (this.hovered === s) ? EM_SECTION_COLORS[s] : "white";
      }
    });
  }

  updateSectionInfo(idx) {
    this.sectionNameTarget.innerText = EM_SECTION_NAMES[idx];
    this.sectionCodeTarget.innerText = EM_SECTION_CODES[idx];
    this.sectionLabelTarget.innerText = EM_SECTION_LABELS[idx];
    this.sectionPromptTarget.innerText = EM_SECTION_PROMPTS[idx];
  }

  switchRole(event) {
    const idx = parseInt(event.currentTarget.dataset.roleIdx);
    if (idx === this.displayIdx) return;
    this.displayIdx = idx;
    this.roleButtonTargets.forEach((btn, i) => {
      btn.classList.toggle("text-neutral-50", i === idx);
      btn.classList.toggle("text-neutral-500", i !== idx);
    });
    this.render();
  }

  mutate() {
    const available = EM_SECTIONS.map((_, i) => i).filter(i => !this.mutated.has(i));
    if (available.length === 0) return;
    const target = available[Math.floor(Math.random() * available.length)];
    
    // Out animation
    const rects = Array.from(this.svgTarget.children).filter(r => parseInt(r.dataset.section) === target);
    rects.forEach((r, i) => {
      setTimeout(() => {
        r.style.opacity = "0";
        r.style.transform = "scaleY(0)";
      }, i * EM_MUTATE_STAGGER);
    });

    // In animation
    setTimeout(() => {
      this.mutated.add(target);
      rects.forEach((r, i) => {
        r.style.fill = EM_MUTATE_COLOR;
        setTimeout(() => {
          r.style.opacity = "1";
          r.style.transform = "scaleY(1)";
        }, i * EM_MUTATE_STAGGER);
      });
      this.updateColors();
    }, EM_ANIM_MS + (rects.length * EM_MUTATE_STAGGER));
  }
}
