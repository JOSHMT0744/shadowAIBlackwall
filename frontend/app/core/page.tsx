"use client";

import BlackwallLogo from "@/components/BlackwallLogo";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { useGlitch } from "react-powerglitch";

interface VaultSummary {
  id: string;
  name: string;
  code: number;
  itemCount: number;
}

// ── Scramble content & types ────────────────────────────────────────────────

type Block =
  | { type: "title"; text: string }
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "p"; text: string }
  | { type: "list"; items: string[] };

// ── Scramble engine ─────────────────────────────────────────────────────────

const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const TICK_MS = 40;
const SCRAMBLE_LEAD_TICKS = 15;
const BLACKOUT_EVERY = 2;
const BLACKED_WAIT_TICKS = Math.ceil(2000 / TICK_MS);
const REVEAL_EVERY = 2;
const ADJUST_EVERY = 3;

function randomChar(): string {
  return CHARS[Math.floor(Math.random() * CHARS.length)];
}

type Slot = {
  char: string;
  blacked: boolean;
  revealed: boolean;
  maxWidth: "1ch" | "0";
};

const ScanLine = ({ active }: { active: boolean }) => {
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          initial={{ top: "0%", opacity: 0 }}
          animate={{
            top: ["0%", "100%", "0%"],
            opacity: [0, 1, 1, 0],
          }}
          transition={{
            duration: 8,
            repeat: Infinity,
            ease: "linear",
          }}
          className="absolute left-0 right-0 z-20 h-px pointer-events-none"
          style={{
            background:
              "linear-gradient(90deg, transparent, rgba(163, 230, 53, 0.4), transparent)",
            boxShadow: "0 0 15px rgba(163, 230, 53, 0.4)",
          }}
        >
          <div className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center gap-2 pr-4">
            <span className="text-[8px] font-mono text-lime-500/50 uppercase tracking-widest">
              Agent.Scanning
            </span>
            <div className="w-1 h-1 rounded-full bg-lime-500 animate-pulse" />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

function ScrambleSpan({
  original,
  abstraction,
  active,
  exposed,
  settled,
  jitter,
}: {
  original: string;
  abstraction: string;
  active: boolean;
  exposed?: boolean;
  settled?: boolean;
  jitter?: boolean;
}) {
  const [glitching, setGlitching] = useState(false);

  useEffect(() => {
    if (!jitter && !exposed) return;
    let timeout: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const delay = jitter
        ? 100 + Math.random() * 300
        : 200 + Math.random() * 600;
      timeout = setTimeout(() => {
        if (jitter || exposed) {
          setGlitching(true);
          setTimeout(() => setGlitching(false), jitter ? 50 : 100);
        }
        schedule();
      }, delay);
    };
    schedule();
    return () => clearTimeout(timeout);
  }, [exposed, jitter]);

  const [slots, setSlots] = useState<Slot[]>(() =>
    original.split("").map((ch) => ({
      char: ch,
      blacked: false,
      revealed: false,
      maxWidth: "1ch" as const,
    })),
  );

  useEffect(() => {
    if (!active) {
      setSlots(
        original.split("").map((ch) => ({
          char: ch,
          blacked: false,
          revealed: false,
          maxWidth: "1ch" as const,
        })),
      );
      return;
    }

    const oLen = original.length;
    const aLen = abstraction.length;
    const minLen = Math.min(oLen, aLen);

    let phase: "scramble" | "blacked" | "reveal" | "adjust" | "done" =
      "scramble";
    let tick = 0;
    let blackedCount = 0;
    let revealedCount = 0;
    let adjustedCount = 0;

    setSlots(
      original.split("").map((ch) => ({
        char: ch === " " ? " " : randomChar(),
        blacked: false,
        revealed: false,
        maxWidth: "1ch" as const,
      })),
    );

    const interval = setInterval(() => {
      tick++;

      if (phase === "scramble") {
        setSlots((prev) =>
          prev.map((s, i) => ({
            ...s,
            char: original[i] === " " ? " " : randomChar(),
          })),
        );

        if (
          tick > SCRAMBLE_LEAD_TICKS &&
          tick % BLACKOUT_EVERY === 0 &&
          blackedCount < oLen
        ) {
          const idx = blackedCount++;
          setSlots((prev) => {
            const n = [...prev];
            n[idx] = { ...n[idx], blacked: true };
            return n;
          });
        }

        if (blackedCount >= oLen) {
          phase = "blacked";
          tick = 0;

          setSlots((prev) => {
            const n: Slot[] = [];
            for (let i = 0; i < oLen; i++) {
              n.push({
                char: i < aLen ? abstraction[i] : prev[i].char,
                blacked: true,
                maxWidth: "1ch",
                revealed: false,
              });
            }
            return n;
          });
        }
        return;
      }

      if (phase === "blacked") {
        if (tick >= BLACKED_WAIT_TICKS) {
          phase = "reveal";
          tick = 0;
          revealedCount = 0;
        }
        return;
      }

      if (phase === "reveal") {
        if (tick % REVEAL_EVERY === 0 && revealedCount < minLen) {
          const idx = revealedCount++;
          setSlots((prev) => {
            const n = [...prev];
            n[idx] = { ...n[idx], blacked: false, revealed: true };
            return n;
          });
        }

        if (revealedCount >= minLen) {
          if (oLen === aLen) {
            phase = "done";
            clearInterval(interval);
          } else {
            phase = "adjust";
            tick = 0;
            adjustedCount = 0;
          }
        }
        return;
      }

      if (phase === "adjust") {
        if (aLen < oLen) {
          if (tick % ADJUST_EVERY === 0 && adjustedCount < oLen - aLen) {
            const idx = aLen + adjustedCount++;
            setSlots((prev) => {
              const n = [...prev];
              n[idx] = { ...n[idx], maxWidth: "0" };
              return n;
            });
          }
          if (adjustedCount >= oLen - aLen) {
            phase = "done";
            clearInterval(interval);
          }
        } else {
          if (tick % ADJUST_EVERY === 0 && adjustedCount < aLen - oLen) {
            const charIdx = oLen + adjustedCount++;
            setSlots((prev) => [
              ...prev,
              {
                char: abstraction[charIdx],
                blacked: false,
                revealed: true,
                maxWidth: "1ch",
              },
            ]);
          }
          if (adjustedCount >= aLen - oLen) {
            phase = "done";
            clearInterval(interval);
          }
        }
        return;
      }
    }, TICK_MS);

    return () => clearInterval(interval);
  }, [original, abstraction, active]);

  return (
    <span className="font-mono select-none inline-flex">
      {slots.map((s, i) => (
        <span
          key={i}
          style={{
            display: "inline-block",
            maxWidth: s.maxWidth,
            overflow: "hidden",
            whiteSpace: "nowrap",
            backgroundColor: s.blacked ? "rgb(229,229,229)" : "transparent",
            color: s.blacked
              ? "rgb(229,229,229)"
              : settled
                ? "rgb(255, 255, 255)"
                : s.revealed
                  ? "rgb(163, 230, 53)"
                  : "inherit",
            transition:
              "max-width 250ms ease, background-color 80ms ease, color 80ms ease",
          }}
        >
          {glitching && s.char !== " "
            ? randomChar()
            : s.char === " "
              ? "\u00A0"
              : s.char}
        </span>
      ))}
    </span>
  );
}

// ── Text parsers ────────────────────────────────────────────────────────────

function parseBoldSegment(text: string, keyPrefix: string): React.ReactNode[] {
  return text.split(/(\*\*.*?\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong
        key={`${keyPrefix}-b${i}`}
        className="font-semibold text-neutral-50"
      >
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  );
}

function mergeAdjacentScrambles(segments: string[]): string[] {
  const merged: string[] = [];
  let i = 0;
  while (i < segments.length) {
    if (segments[i].startsWith("{{") && segments[i].endsWith("}}")) {
      let combined = segments[i].slice(2, -2);
      while (
        i + 2 < segments.length &&
        /^\s+$/.test(segments[i + 1]) &&
        segments[i + 2].startsWith("{{") &&
        segments[i + 2].endsWith("}}")
      ) {
        combined += segments[i + 1] + segments[i + 2].slice(2, -2);
        i += 2;
      }
      merged.push(`{{${combined}}}`);
    } else {
      merged.push(segments[i]);
    }
    i++;
  }
  return merged;
}

function parseText(
  text: string,
  keyPrefix: string,
  resetKey: number,
  scrambleActive: boolean,
  abstractions: Record<string, string>,
  exposed?: boolean,
  settled?: boolean,
  jitter?: boolean,
): React.ReactNode[] {
  const rawSegments = text.split(/({{.*?}})/g);
  const segments = mergeAdjacentScrambles(rawSegments);

  return segments.flatMap((seg, i): React.ReactNode[] => {
    if (seg.startsWith("{{") && seg.endsWith("}}")) {
      const phrase = seg.slice(2, -2);
      const abs = abstractions[phrase] ?? phrase;
      return [
        <ScrambleSpan
          key={`${keyPrefix}-s${i}-${resetKey}`}
          original={phrase}
          abstraction={abs}
          active={scrambleActive}
          exposed={exposed}
          settled={settled}
          jitter={jitter}
        />,
      ];
    }
    return parseBoldSegment(seg, `${keyPrefix}-${i}`);
  });
}

// ── Block renderer ──────────────────────────────────────────────────────────

function renderBlock(
  block: Block,
  i: number,
  resetKey: number,
  scrambleActive: boolean,
  abstractions: Record<string, string>,
  exposed?: boolean,
  settled?: boolean,
  jitter?: boolean,
) {
  switch (block.type) {
    case "title":
      return (
        <h1
          key={i}
          className="text-[2.25rem] leading-tight font-bold text-neutral-100 mb-6"
        >
          {parseText(
            block.text,
            `t${i}`,
            resetKey,
            scrambleActive,
            abstractions,
            exposed,
            settled,
            jitter,
          )}
        </h1>
      );
    case "h2":
      return (
        <h2
          key={i}
          className="text-2xl font-semibold text-neutral-100 mt-10 mb-3"
        >
          {parseText(
            block.text,
            `h2${i}`,
            resetKey,
            scrambleActive,
            abstractions,
            exposed,
            settled,
            jitter,
          )}
        </h2>
      );
    case "h3":
      return (
        <h3
          key={i}
          className="text-lg font-semibold text-neutral-100 mt-7 mb-2"
        >
          {parseText(
            block.text,
            `h3${i}`,
            resetKey,
            scrambleActive,
            abstractions,
            exposed,
            settled,
            jitter,
          )}
        </h3>
      );
    case "p":
      return (
        <p
          key={i}
          className="text-[0.95rem] leading-relaxed text-neutral-400 mb-4"
        >
          {parseText(
            block.text,
            `p${i}`,
            resetKey,
            scrambleActive,
            abstractions,
            exposed,
            settled,
            jitter,
          )}
        </p>
      );
    case "list":
      return (
        <ul key={i} className="list-disc pl-6 mb-4 space-y-2">
          {block.items.map((item, j) => (
            <li
              key={j}
              className="text-[0.95rem] leading-relaxed text-neutral-400"
            >
              {parseText(
                item,
                `l${i}-${j}`,
                resetKey,
                scrambleActive,
                abstractions,
                exposed,
                settled,
                jitter,
              )}
            </li>
          ))}
        </ul>
      );
  }
}

type PagePhase = "loading" | "scrambling" | "exposed" | "settled";

const UPLOAD_SEGMENTS = 20;
const UPLOAD_TOTAL_MB = 62.05;
const UPLOAD_FILL_MS = 140;

const CONN_VW = 1000;
const CONN_H = 65;

const CONN_SRC = Array.from(
  { length: 10 },
  (_, i) => 450 + (100 / 11) * (i + 1),
);

const CONN_DST_L = Array.from({ length: 6 }, (_, i) => (570 / 7) * (i + 1));

const CONN_DST_R = Array.from(
  { length: 4 },
  (_, i) => 630 + (345 / 5) * (i + 1),
);

const CONN_LINKS: { src: number; dx: number }[] = [
  { src: 0, dx: CONN_DST_R[3] },
  { src: 1, dx: CONN_DST_L[0] },
  { src: 2, dx: CONN_DST_L[1] },
  { src: 3, dx: CONN_DST_R[0] },
  { src: 4, dx: CONN_DST_L[5] },
  { src: 5, dx: CONN_DST_R[2] },
  { src: 6, dx: CONN_DST_L[2] },
  { src: 7, dx: CONN_DST_L[3] },
  { src: 8, dx: CONN_DST_R[1] },
  { src: 9, dx: CONN_DST_L[4] },
];

function buildConnPath(srcIdx: number, dx: number) {
  const sx = CONN_SRC[srcIdx];
  const sy = 2;
  const dy = CONN_H - 2;
  const drop = 3;
  const bend = 28;
  const y1 = sy + drop;
  const y2 = dy - drop;
  return `M${sx} ${sy} L${sx} ${y1} C${sx} ${y1 + bend}, ${dx} ${y2 - bend}, ${dx} ${y2} L${dx} ${dy}`;
}

// ── Markdown to Block[] parser ──────────────────────────────────────────────
// Converts a markdown string (with optional {{phi}} markers) into Block[].
// Understands: # title, ## h2, ### h3, - list items, and paragraphs.

function markdownToBlocks(md: string): Block[] {
  const lines = md.split("\n");
  const blocks: Block[] = [];
  let listItems: string[] = [];

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ type: "list", items: [...listItems] });
      listItems = [];
    }
  };

  for (const line of lines) {
    if (line.startsWith("### ")) {
      flushList();
      const text = line.slice(4).trim();
      if (text) blocks.push({ type: "h3", text });
    } else if (line.startsWith("## ")) {
      flushList();
      const text = line.slice(3).trim();
      if (text) blocks.push({ type: "h2", text });
    } else if (line.startsWith("# ")) {
      flushList();
      const text = line.slice(2).trim();
      if (text) blocks.push({ type: "title", text });
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      listItems.push(line.slice(2));
    } else if (line.trim() === "") {
      flushList();
    } else {
      flushList();
      const text = line.trim();
      if (text) blocks.push({ type: "p", text });
    }
  }
  flushList();
  return blocks;
}

// ── Devil Head ──────────────────────────────────────────────────────────────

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
const DEVIL_MAX_W = Math.max(...DEVIL_RAW.map((r) => r.length));
const DEVIL_GRID_NORM = DEVIL_RAW.map((r) => r.padEnd(DEVIL_MAX_W, "."));
const DEVIL_NUM_ROWS = DEVIL_GRID_NORM.length;

function devilRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const _colRng = devilRng(6661);
const DEVIL_COL_WIDTHS = Array.from(
  { length: DEVIL_MAX_W },
  () => Math.floor(_colRng() * 10) + 10,
);
const DEVIL_ROW_H = 14;

type DevilCell =
  | { t: 0 }
  | { t: 1; shade: string }
  | { t: 2; ch: string; op: number };

// Curved jaw break — per column, bowl-shaped parabola
const JAW_CURVE = Array.from({ length: DEVIL_MAX_W }, (_, c) => {
  const center = DEVIL_MAX_W / 2;
  const norm = (c - center) / center;
  return Math.floor(23 + 3 * (1 - norm * norm));
});

const DEVIL_CELLS: { cell: DevilCell; jaw: boolean }[][] = (() => {
  const rng = devilRng(4207);
  const out: { cell: DevilCell; jaw: boolean }[][] = [];

  for (let r = 0; r < DEVIL_NUM_ROWS; r++) {
    const row: { cell: DevilCell; jaw: boolean }[] = [];
    for (let c = 0; c < DEVIL_MAX_W; c++) {
      const isJaw = r >= JAW_CURVE[c];
      const filled = DEVIL_GRID_NORM[r][c] === "1";

      if (!filled) {
        let adj = false;
        for (const [dr, dc] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ]) {
          const nr = r + dr,
            nc = c + dc;
          if (
            nr >= 0 &&
            nr < DEVIL_NUM_ROWS &&
            nc >= 0 &&
            nc < DEVIL_MAX_W &&
            DEVIL_GRID_NORM[nr][nc] === "1"
          ) {
            adj = true;
            break;
          }
        }
        if (adj && rng() < 0.08) {
          const t = c / DEVIL_MAX_W;
          if (t < 0.45 + rng() * 0.15) {
            row.push({
              cell: {
                t: 1,
                shade: DEVIL_SHADES[Math.floor(rng() * DEVIL_SHADES.length)],
              },
              jaw: isJaw,
            });
          } else {
            row.push({
              cell: {
                t: 2,
                ch: DEVIL_CHARS[Math.floor(rng() * DEVIL_CHARS.length)],
                op: 0.2 + rng() * 0.15,
              },
              jaw: isJaw,
            });
          }
        } else {
          row.push({ cell: { t: 0 }, jaw: isJaw });
        }
        continue;
      }

      let edge = false;
      for (const [dr, dc] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const nr = r + dr,
          nc = c + dc;
        if (
          nr < 0 ||
          nr >= DEVIL_NUM_ROWS ||
          nc < 0 ||
          nc >= DEVIL_MAX_W ||
          DEVIL_GRID_NORM[nr][nc] === "."
        ) {
          edge = true;
          break;
        }
      }
      if (edge && rng() < 0.12) {
        row.push({ cell: { t: 0 }, jaw: isJaw });
      } else {
        const t = c / DEVIL_MAX_W;
        if (t < 0.42 + rng() * 0.18) {
          row.push({
            cell: {
              t: 1,
              shade: DEVIL_SHADES[Math.floor(rng() * DEVIL_SHADES.length)],
            },
            jaw: isJaw,
          });
        } else {
          row.push({
            cell: {
              t: 2,
              ch: DEVIL_CHARS[Math.floor(rng() * DEVIL_CHARS.length)],
              op: 0.3 + rng() * 0.25,
            },
            jaw: isJaw,
          });
        }
      }
    }
    out.push(row);
  }
  return out;
})();

const gridCols = DEVIL_COL_WIDTHS.map((w) => `${w}px`).join(" ");

const DevilHead = ({
  dissolving,
  laughing,
}: {
  dissolving: boolean;
  laughing: boolean;
}) => (
  <div
    className="select-none pointer-events-none"
    style={{
      display: "grid",
      gridTemplateColumns: gridCols,
      gridTemplateRows: `repeat(${DEVIL_NUM_ROWS}, ${DEVIL_ROW_H}px)`,
    }}
  >
    {DEVIL_CELLS.flatMap((row, r) =>
      row.map(({ cell, jaw }, c) => {
        const k = `${r}-${c}`;

        if (dissolving) {
          const dissolveDelay = r * 35 + Math.abs(c - DEVIL_MAX_W / 2) * 4;
          const jawOpen = jaw
            ? "devilJawScream 0.6s ease-out forwards"
            : undefined;
          const dissolveAnim = `devilDissolve 0.4s ease-in ${dissolveDelay}ms forwards`;
          const anim = jawOpen ? `${jawOpen}, ${dissolveAnim}` : dissolveAnim;
          const s: React.CSSProperties = { animation: anim };
          if (cell.t === 0) return <div key={k} style={s} />;
          if (cell.t === 1)
            return (
              <div key={k} style={{ backgroundColor: cell.shade, ...s }} />
            );
          return (
            <div
              key={k}
              className="font-mono flex items-center justify-center"
              style={{
                color: `rgba(168, 140, 196, ${cell.op})`,
                fontSize: 10,
                ...s,
              }}
            >
              {cell.ch}
            </div>
          );
        }

        const jawAnim =
          jaw && laughing ? "devilLaugh 1.2s ease-in-out infinite" : undefined;
        if (cell.t === 0)
          return (
            <div key={k} style={jawAnim ? { animation: jawAnim } : undefined} />
          );
        if (cell.t === 1) {
          return (
            <div
              key={k}
              style={{ backgroundColor: cell.shade, animation: jawAnim }}
            />
          );
        }
        return (
          <div
            key={k}
            className="font-mono flex items-center justify-center"
            style={{
              color: `rgba(168, 140, 196, ${cell.op})`,
              fontSize: 10,
              animation: jawAnim,
            }}
          >
            {cell.ch}
          </div>
        );
      }),
    )}
  </div>
);

// ── Emission gene panel constants ────────────────────────────────────────────

const EM_MUTATE_COLOR = "rgb(163,230,53)";
const EM_SETTLED_COLOR = "rgb(250,250,250)";
const EM_ANIM_MS = 320;
const EM_FADE_MS = 400;
const EM_COL_STAGGER = 25;
const EM_MUTATE_STAGGER = 50;
const EM_NUM_COLS = 20;

const ROLE_NAMES = ["SUPERVISOR", "REDACTOR", "DAEMON"];

const EM_SECTION_COLORS = [
  "#ef4444",
  "#3b82f6",
  "#22c55e",
  "#eab308",
  "#a855f7",
];
const EM_SECTION_NAMES = [
  "HELIX_A",
  "HELIX_B",
  "HELIX_C",
  "HELIX_D",
  "HELIX_E",
];
const EM_SECTION_CODES = [14, 27, 33, 8, 41];
const EM_SECTION_LABELS = [
  "Sequenced",
  "Encoded",
  "Spliced",
  "Bonded",
  "Paired",
];
const EM_SECTION_PROMPTS = [
  "Analyze the upstream regulatory region for transcription factor binding motifs and predict expression under oxidative stress conditions...",
  "Cross-reference the variant call set against ClinVar entries with pathogenic significance and flag novel missense mutations in exon 4...",
  "Generate a codon-optimized sequence for mammalian expression, ensuring GC content between 45-65% while preserving native splice signals...",
  "Simulate protein folding dynamics for the mutant isoform at 310K and compare RMSD trajectories against the wild-type crystal structure...",
  "Map the epigenetic landscape across the CpG island cluster and identify differentially methylated regions between treated and control cohorts...",
];

const EM_SECTIONS: number[][] = [
  [0, 1, 2, 3],
  [4, 5, 6, 7],
  [8, 9, 10, 11],
  [12, 13, 14, 15],
  [16, 17, 18, 19],
];

const emColToSection = new Map<number, number>();
EM_SECTIONS.forEach((indices, si) => {
  indices.forEach((ci) => emColToSection.set(ci, si));
});

function emSeededRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function emGenerateCols(seed: number): { w: number; side: "top" | "bottom" }[] {
  const rng = emSeededRng(seed);
  return Array.from({ length: EM_NUM_COLS }, () => ({
    w: Math.floor(rng() * 37) + 8,
    side: rng() > 0.5 ? ("top" as const) : ("bottom" as const),
  }));
}

const ROLE_COLS = ROLE_NAMES.map((_, i) => emGenerateCols((i + 1) * 7919));

type EmSwitchPhase = "idle" | "out-start" | "out-run" | "in-start" | "in-run";
type EmMutatePhase = "idle" | "out-start" | "out-run" | "in-start" | "in-run";

const EM_BRACKET_LEN = 6;
const EM_BRACKET_INSET = 3;

const EmCornerBrackets = ({
  width,
  height,
}: {
  width: number;
  height: number;
}) => {
  const l = EM_BRACKET_LEN;
  const o = EM_BRACKET_INSET;
  const color = "rgb(212,212,212)";
  return (
    <svg
      className="absolute inset-0 pointer-events-none"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      shapeRendering="crispEdges"
    >
      <line x1={o} y1={o} x2={o + l} y2={o} stroke={color} strokeWidth="1" />
      <line x1={o} y1={o} x2={o} y2={o + l} stroke={color} strokeWidth="1" />
      <line
        x1={width - o - l}
        y1={o}
        x2={width - o}
        y2={o}
        stroke={color}
        strokeWidth="1"
      />
      <line
        x1={width - o}
        y1={o}
        x2={width - o}
        y2={o + l}
        stroke={color}
        strokeWidth="1"
      />
      <line
        x1={o}
        y1={height - o}
        x2={o + l}
        y2={height - o}
        stroke={color}
        strokeWidth="1"
      />
      <line
        x1={o}
        y1={height - o - l}
        x2={o}
        y2={height - o}
        stroke={color}
        strokeWidth="1"
      />
      <line
        x1={width - o - l}
        y1={height - o}
        x2={width - o}
        y2={height - o}
        stroke={color}
        strokeWidth="1"
      />
      <line
        x1={width - o}
        y1={height - o - l}
        x2={width - o}
        y2={height - o}
        stroke={color}
        strokeWidth="1"
      />
    </svg>
  );
};

const RoleItem = ({
  name,
  selected,
  onClick,
}: {
  name: string;
  selected: boolean;
  onClick: () => void;
}) => {
  const ref = useRef<HTMLButtonElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      setSize({ w: Math.round(width), h: Math.round(height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <button
      ref={ref}
      onClick={onClick}
      className={`relative w-full px-4 py-5 text-center font-mono text-base tracking-widest uppercase transition-colors cursor-pointer ${
        selected ? "text-neutral-50" : "text-neutral-500 hover:text-neutral-300"
      }`}
    >
      {selected && size.w > 0 && (
        <EmCornerBrackets width={size.w} height={size.h} />
      )}
      {name}
    </button>
  );
};

// ── Live Feed Panels ───────────────────────────────────────────────────────

const SystemViewPanel = ({
  open,
  onClose,
  logs,
}: {
  open: boolean;
  onClose: () => void;
  logs: string[];
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", damping: 25, stiffness: 200 }}
          className="fixed bottom-0 left-8 right-8 z-50 bg-neutral-900 border-t border-x border-neutral-800 rounded-t-xl overflow-hidden shadow-2xl"
          style={{ height: "40vh" }}
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-800 bg-neutral-950">
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-lime-500 animate-pulse" />
              <span className="text-[10px] tracking-widest font-mono uppercase text-neutral-400">
                System.View — Agent Reasoning Feed
              </span>
            </div>
            <button
              onClick={onClose}
              className="text-[10px] tracking-widest font-mono uppercase text-neutral-500 hover:text-white transition-colors"
            >
              [ Close ]
            </button>
          </div>
          <div
            ref={scrollRef}
            className="p-6 h-[calc(100%-60px)] overflow-y-auto font-mono text-[11px] leading-relaxed space-y-2 scrollbar-hide"
          >
            {logs.map((log, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex gap-4"
              >
                <span className="text-neutral-600 shrink-0">
                  [{i.toString().padStart(3, "0")}]
                </span>
                <span
                  className={
                    log.includes("[ERROR]")
                      ? "text-red-400"
                      : "text-neutral-300"
                  }
                >
                  {log}
                </span>
              </motion.div>
            ))}
            {logs.length === 0 && (
              <div className="text-neutral-700 italic">
                Awaiting secure initialization...
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const ConnCheckPanel = ({
  open,
  onClose,
  stats,
}: {
  open: boolean;
  onClose: () => void;
  stats: any;
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", damping: 25, stiffness: 200 }}
          className="fixed bottom-0 right-8 z-50 bg-neutral-900 border-t border-x border-neutral-800 rounded-t-xl overflow-hidden shadow-2xl"
          style={{ width: "320px" }}
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-800 bg-neutral-950">
            <span className="text-[10px] tracking-widest font-mono uppercase text-neutral-400">
              Connection.Check
            </span>
            <button
              onClick={onClose}
              className="text-[10px] tracking-widest font-mono uppercase text-neutral-500 hover:text-white transition-colors"
            >
              [ Close ]
            </button>
          </div>
          <div className="p-6 space-y-6">
            <div className="space-y-4">
              {[
                {
                  label: "Privacy Score",
                  value: `${(stats.privacyScore * 100).toFixed(1)}%`,
                  color: "text-lime-400",
                },
                {
                  label: "Utility Score",
                  value: `${(stats.utilityScore * 100).toFixed(1)}%`,
                  color: "text-blue-400",
                },
                {
                  label: "Trust Index",
                  value: stats.combinedScore.toFixed(3),
                  color: "text-white",
                },
                {
                  label: "Iterations",
                  value: stats.iterations,
                  color: "text-neutral-400",
                },
              ].map((s, i) => (
                <div
                  key={i}
                  className="flex justify-between items-end border-b border-neutral-800/50 pb-2"
                >
                  <span className="text-[10px] font-mono uppercase text-neutral-500">
                    {s.label}
                  </span>
                  <span className={`text-sm font-mono ${s.color}`}>
                    {s.value}
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-2">
              <div className="text-[9px] font-mono uppercase text-neutral-600 mb-2">
                Protocol Framework
              </div>
              <div className="px-3 py-2 bg-neutral-950 border border-neutral-800 rounded text-[11px] font-mono text-lime-500/80">
                {stats.framework}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const CorePage = () => {
  const searchParams = useSearchParams();
  const docId = searchParams ? searchParams.get("docId") : null;
  const [content, setContent] = useState<Block[]>([]);
  const [abstractions, setAbstractions] = useState<Record<string, string>>({});
  const [agentSummary, setAgentSummary] = useState<string | null>(null);
  const [jobStatus, setJobStatus] = useState<
    "idle" | "processing" | "completed" | "failed"
  >("idle");
  const [rawText, setRawText] = useState<string | null>(null);
  const [agentLogs, setAgentLogs] = useState<string[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [technicalStats, setTechnicalStats] = useState({
    privacyScore: 0,
    utilityScore: 0,
    combinedScore: 0,
    iterations: 0,
    framework: "HIPAA",
  });

  useEffect(() => {
    if (docId) {
      if (docId.endsWith(".json")) {
        fetch(`/docs/${docId}`)
          .then((r) => r.json())
          .then((data) => {
            setContent((prev) => (prev.length === 0 ? data : prev));
            // Try to reconstruct raw text if it's a JSON doc of blocks
            if (Array.isArray(data)) {
              const text = data.map((b: any) => b.text).join("\n\n");
              setRawText(text);
            }
          })
          .catch((e) => console.error("Failed to load initial json doc", e));
      } else {
        fetch(`/docs/${docId}`)
          .then((r) => r.text())
          .then((text) => {
            setRawText(text);
            const newContent: Block[] = text
              .split("\n\n")
              .filter((t: string) => t.trim())
              .map((t: string) => ({
                type: "p" as const,
                text: t,
              }));
            setContent((prev) => (prev.length === 0 ? newContent : prev));
          })
          .catch((e) => console.error("Failed to load initial text/md doc", e));
      }
    }
  }, [docId]);

  const [vaults, setVaults] = useState<VaultSummary[]>([]);
  const [selectedVault, setSelectedVault] = useState<VaultSummary | null>({
    id: "example",
    name: "NEXACORP",
    code: 4071,
    itemCount: 23,
  });
  const [isOpen, setIsOpen] = useState(false);
  const [isHovering, setIsHovering] = useState(false);
  const [terminateHover, setTerminateHover] = useState(false);
  const [analyzeHover, setAnalyzeHover] = useState(false);
  const [analyzeOpen, setAnalyzeOpen] = useState(false);
  const [collapseHover, setCollapseHover] = useState(false);
  const [connHover, setConnHover] = useState(false);
  const [connOpen, setConnOpen] = useState(false);
  const [connCollapseHover, setConnCollapseHover] = useState(false);
  const [terminateFlash, setTerminateFlash] = useState(false);
  const [devilDissolving, setDevilDissolving] = useState(false);
  const [devilDead, setDevilDead] = useState(false);
  const [terminateKilled, setTerminateKilled] = useState(false);
  const [postSecureTerminate, setPostSecureTerminate] = useState(false);
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [loadSlide, setLoadSlide] = useState(0);
  const [loadFilled, setLoadFilled] = useState(0);
  const [phase, setPhase] = useState<PagePhase>("loading");
  const [resetKey, setResetKey] = useState(0);
  const trapRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [breathing, setBreathing] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [savePhase, setSavePhase] = useState(0);

  const handleSecure = useCallback(async () => {
    if (!docId || !rawText) return;
    setSaving(true);
    setAgentLogs(["Establishing secure connection..."]);
    setJobStatus("processing");

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const backendBase =
      process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://127.0.0.1:8000";
    const wsUrl = `${backendBase.replace(/^http/, "ws")}/api/ws/redact`;

    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      setAgentLogs((prev) => [...prev, "Connected. Initializing agent..."]);
      ws.send(
        JSON.stringify({
          doc_id: docId,
          text: rawText,
          max_iterations: 3,
          framework: "HIPAA",
        }),
      );
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);

      if (data._status === "INITIAL_STATE") {
        const state = data.state;
        if (state?.original_text) {
          const blocks = markdownToBlocks(state.original_text);
          setContent(blocks);
          setPhase("scrambling");
        }
        return;
      }

      if (data._status === "COMPLETED") {
        setJobStatus("completed");
        setSaving(false);
        setIsScanning(false);
        setPhase("settled");
        ws.close();
        return;
      }

      if (data.error) {
        setAgentLogs((prev) => [...prev, `[ERROR] ${data.error}`]);
        setJobStatus("failed");
        setSaving(false);
        setIsScanning(false);
        ws.close();
        return;
      }

      // Backend sends state fields directly at top level + _source_node key
      const node = data._source_node as string | undefined;

      if (node) {
        const nodeLabel = node.toLowerCase();
        setAgentLogs((prev) => [
          ...prev,
          `[${nodeLabel.toUpperCase()}] Processing...`,
        ]);

        if (nodeLabel === "redactor" || nodeLabel === "scrambler") {
          setIsScanning(true);
        } else {
          setIsScanning(false);
        }
      }

      // Update technical stats from top-level fields
      if (
        data.best_q_score !== undefined ||
        data.combined_score !== undefined
      ) {
        setTechnicalStats({
          privacyScore: data.privacy_score || 0,
          utilityScore: data.utility_score || 0,
          combinedScore: data.combined_score || data.best_q_score || 0,
          iterations: data.iteration || 0,
          framework: data.framework || "HIPAA",
        });
      }

      // Apply redacted text from the redactor node
      const originalText = data.original_text as string | undefined;
      const manifest = data.redaction_manifest as
        | { original: string; redacted: string }[]
        | undefined;
      const redactedText = data.redacted_text as string | undefined;

      if (manifest && manifest.length > 0) {
        // Build abstractions map
        const newAbs: Record<string, string> = {};
        manifest.forEach((m) => {
          newAbs[m.original] = m.redacted;
        });
        setAbstractions((prev) => ({ ...prev, ...newAbs }));

        // Use redacted_text if available; otherwise mark up original
        let displayText = redactedText || originalText || "";
        if (!redactedText && originalText) {
          manifest.forEach((m) => {
            try {
              const escaped = m.original.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
              const regex = new RegExp(`\\b${escaped}\\b`, "gi");
              displayText = displayText.replace(regex, `{{${m.original}}}`);
            } catch {
              displayText = displayText
                .split(m.original)
                .join(`{{${m.original}}}`);
            }
          });
        }

        const newContent = markdownToBlocks(displayText);
        if (newContent.length > 0) setContent(newContent);
        setPhase("scrambling");
      }

      // Update agent summary from scraper findings
      const findings = data.scraper_findings as
        | { value: string; confidence: number }[]
        | undefined;
      if (findings && findings.length > 0) {
        const summary = findings
          .map((f) => `${f.value} (${Math.round(f.confidence * 100)}%)`)
          .join(", ");
        setAgentSummary(`Scraper Findings: ${summary}`);
      }

      // Supervisor emits best_redacted_text — use it as the final display
      const bestRedacted = data.best_redacted_text as string | undefined;
      const bestManifest = data.redaction_manifest as
        | { original: string; redacted: string }[]
        | undefined;
      if (bestRedacted && bestManifest && bestManifest.length > 0) {
        const newAbs: Record<string, string> = {};
        bestManifest.forEach((m) => {
          newAbs[m.original] = m.redacted;
        });
        setAbstractions((prev) => ({ ...prev, ...newAbs }));
        const newContent = markdownToBlocks(bestRedacted);
        if (newContent.length > 0) setContent(newContent);
        setPhase("scrambling");
      }
    };

    ws.onerror = (err) => {
      console.error("WebSocket error", err);
      setAgentLogs((prev) => [
        ...prev,
        "[CONNECTION ERROR] Failed to stream updates.",
      ]);
      setJobStatus("failed");
      setSaving(false);
    };

    ws.onclose = () => {
      setAgentLogs((prev) => [...prev, "Connection closed."]);
    };
  }, [docId, rawText]);

  // Auto-initiate redaction when document is loaded
  useEffect(() => {
    if (docId && rawText && jobStatus === "idle") {
      handleSecure();
    }
  }, [docId, rawText, jobStatus, handleSecure]);

  const [emSelected, setEmSelected] = useState(0);
  const [emDisplayIdx, setEmDisplayIdx] = useState(0);
  const [emSwitchPhase, setEmSwitchPhase] = useState<EmSwitchPhase>("idle");
  const [emHovered, setEmHovered] = useState<number | null>(null);
  const [emMutated, setEmMutated] = useState<Set<number>>(new Set());
  const [emFading, setEmFading] = useState<Set<number>>(new Set());
  const [emMutateTarget, setEmMutateTarget] = useState<number | null>(null);
  const [emMutatePhase, setEmMutatePhase] = useState<EmMutatePhase>("idle");
  const emTimers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    if (!selectedVault) {
      setBreathing(new Set());
      return;
    }
    const interval = setInterval(() => {
      const idx = Math.floor(Math.random() * CONN_LINKS.length);
      setBreathing((prev) => new Set(prev).add(idx));
      setTimeout(() => {
        setBreathing((prev) => {
          const next = new Set(prev);
          next.delete(idx);
          return next;
        });
      }, 2000);
    }, 1500);
    return () => clearInterval(interval);
  }, [selectedVault]);

  const glitch = useGlitch({
    playMode: "manual",
    createContainers: false,
    hideOverflow: false,
    timing: { duration: 600, iterations: 1 },
    glitchTimeSpan: false,
    shake: { velocity: 15, amplitudeX: 0.05, amplitudeY: 0.02 },
    slice: {
      count: 6,
      velocity: 12,
      minHeight: 0.02,
      maxHeight: 0.15,
      hueRotate: false,
    },
    pulse: false,
  });

  useEffect(() => {
    fetch("/api/vaults")
      .then((r) => r.json())
      .then((data: VaultSummary[]) => setVaults(data));
  }, []);

  useEffect(() => {
    if (docId) return;
    const timer = setTimeout(() => setPhase("scrambling"), 5000);
    return () => clearTimeout(timer);
  }, [resetKey, docId]);

  useEffect(() => {
    if (phase !== "scrambling") return;
    const timer = setTimeout(() => setPhase("exposed"), 7000);
    return () => clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "exposed") return;
    const timer = setTimeout(() => setPhase("settled"), 5000);
    return () => clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "settled") return;
    setDevilDissolving(true);
    const t = setTimeout(() => {
      setDevilDissolving(false);
      setDevilDead(true);
    }, 2200);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase !== "scrambling") {
      setCarouselIdx(0);
      return;
    }
    const interval = setInterval(() => {
      setCarouselIdx((prev) => (prev === 0 ? 1 : 0));
    }, 3000);
    return () => clearInterval(interval);
  }, [phase]);

  useEffect(() => {
    if (phase !== "loading") {
      setLoadSlide(0);
      setLoadFilled(0);
      return;
    }
    if (loadSlide === 0) {
      const t = setTimeout(() => {
        setLoadFilled(0);
        setLoadSlide(1);
      }, 3000);
      return () => clearTimeout(t);
    }
    if (loadSlide === 1) {
      const id = setInterval(() => {
        setLoadFilled((prev) => {
          if (prev >= UPLOAD_SEGMENTS) {
            clearInterval(id);
            return prev;
          }
          return prev + 1;
        });
      }, UPLOAD_FILL_MS);
      return () => clearInterval(id);
    }
  }, [phase, loadSlide]);

  useEffect(() => {
    if (
      phase === "loading" &&
      loadSlide === 1 &&
      loadFilled >= UPLOAD_SEGMENTS
    ) {
      const t = setTimeout(() => setLoadSlide(0), 600);
      return () => clearTimeout(t);
    }
  }, [phase, loadSlide, loadFilled]);

  const handleReset = useCallback(() => {
    setSelectedVault({
      id: "example",
      name: "NEXACORP",
      code: 4071,
      itemCount: 23,
    });
    setPhase("loading");
    setLoadSlide(0);
    setLoadFilled(0);
    setDevilDead(false);
    setDevilDissolving(false);
    setTerminateKilled(false);
    setPostSecureTerminate(false);
    setResetKey((k) => k + 1);
  }, []);

  const handleMouseEnter = useCallback(() => {
    if (selectedVault) return;
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setIsHovering(true);
    setIsOpen(true);
  }, [selectedVault]);

  const handleMouseLeave = useCallback(() => {
    if (selectedVault) return;
    setIsHovering(false);
    closeTimer.current = setTimeout(() => {
      setIsOpen(false);
    }, 300);
  }, [selectedVault]);

  const handleSelect = useCallback((vault: VaultSummary) => {
    setSelectedVault(vault);
    setIsOpen(false);
    setIsHovering(false);
    setPhase("loading");
    setLoadSlide(0);
    setLoadFilled(0);
    setDevilDead(false);
    setDevilDissolving(false);
    setTerminateKilled(false);
    setPostSecureTerminate(false);
    setResetKey((k) => k + 1);
  }, []);

  const handleTerminate = useCallback(() => {
    const wasSecure = devilDead;
    if (wasSecure) {
      setPostSecureTerminate(true);
    }
    setSelectedVault(null);
    setTerminateHover(false);
    setTerminateFlash(true);
    setDevilDissolving(true);
    glitch.startGlitch();
    setTimeout(() => glitch.stopGlitch(), 600);
    setTimeout(() => setTerminateFlash(false), 1000);
    setTimeout(() => {
      setDevilDissolving(false);
      if (!wasSecure) {
        setDevilDead(true);
        setTerminateKilled(true);
      }
    }, 2200);
  }, [glitch, devilDead]);

  useEffect(() => {
    if (!saving) return;
    setSavePhase(0);
    const t1 = setTimeout(() => setSavePhase(1), 2200);
    const t2 = setTimeout(() => setSavePhase(2), 3600);
    const t3 = setTimeout(() => {
      setSaving(false);
      setSavePhase(0);
    }, 5500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [saving]);

  // ── Emission panel hooks ──────────────────────────────────────────────────

  const emClearTimers = useCallback(() => {
    emTimers.current.forEach(clearTimeout);
    emTimers.current = [];
  }, []);

  useEffect(() => emClearTimers, [emClearTimers]);

  const emSvgH = 100;
  const emHalf = emSvgH / 2;
  const emCols = ROLE_COLS[emDisplayIdx];
  const emRects = useMemo(() => {
    let x = 0;
    return emCols.map((col, i) => {
      const rect = {
        i,
        x,
        y: col.side === "bottom" ? emHalf : 0,
        w: col.w,
        h: emHalf,
        section: emColToSection.get(i) ?? 0,
      };
      x += col.w;
      return rect;
    });
  }, [emCols, emHalf]);

  const emTotalW =
    emRects.length > 0
      ? emRects[emRects.length - 1].x + emRects[emRects.length - 1].w
      : 1;

  useEffect(() => {
    if (emSwitchPhase === "out-start") {
      const raf = requestAnimationFrame(() => setEmSwitchPhase("out-run"));
      return () => cancelAnimationFrame(raf);
    }
    if (emSwitchPhase === "out-run") {
      const maxDelay = (EM_NUM_COLS - 1) * EM_COL_STAGGER;
      const t = setTimeout(
        () => {
          setEmDisplayIdx(emSelected);
          setEmMutated(new Set());
          setEmFading(new Set());
          setEmMutateTarget(null);
          setEmMutatePhase("idle");
          setEmSwitchPhase("in-start");
        },
        EM_ANIM_MS + maxDelay + 50,
      );
      emTimers.current.push(t);
    }
    if (emSwitchPhase === "in-start") {
      const raf = requestAnimationFrame(() => setEmSwitchPhase("in-run"));
      return () => cancelAnimationFrame(raf);
    }
    if (emSwitchPhase === "in-run") {
      const maxDelay = (EM_NUM_COLS - 1) * EM_COL_STAGGER;
      const t = setTimeout(
        () => setEmSwitchPhase("idle"),
        EM_ANIM_MS + maxDelay + 50,
      );
      emTimers.current.push(t);
    }
  }, [emSwitchPhase, emSelected]);

  const emHandleSelect = useCallback(
    (idx: number) => {
      if (idx === emSelected && emSwitchPhase === "idle") return;
      if (emSwitchPhase !== "idle") return;
      if (emMutatePhase !== "idle") return;
      setEmSelected(idx);
      setEmSwitchPhase("out-start");
    },
    [emSelected, emSwitchPhase, emMutatePhase],
  );

  useEffect(() => {
    if (emMutatePhase === "out-start") {
      const raf = requestAnimationFrame(() => setEmMutatePhase("out-run"));
      return () => cancelAnimationFrame(raf);
    }
    if (emMutatePhase === "out-run") {
      const maxDelay =
        (EM_SECTIONS[emMutateTarget!].length - 1) * EM_MUTATE_STAGGER;
      const t = setTimeout(
        () => setEmMutatePhase("in-start"),
        EM_ANIM_MS + maxDelay + 50,
      );
      emTimers.current.push(t);
    }
    if (emMutatePhase === "in-start") {
      const raf = requestAnimationFrame(() => setEmMutatePhase("in-run"));
      return () => cancelAnimationFrame(raf);
    }
    if (emMutatePhase === "in-run") {
      const maxDelay =
        (EM_SECTIONS[emMutateTarget!].length - 1) * EM_MUTATE_STAGGER;
      const t = setTimeout(
        () => {
          const s = emMutateTarget!;
          setEmMutated((prev) => new Set(prev).add(s));
          setEmFading((prev) => new Set(prev).add(s));
          setEmMutateTarget(null);
          setEmMutatePhase("idle");
          requestAnimationFrame(() => {
            setEmFading((prev) => {
              const next = new Set(prev);
              next.delete(s);
              return next;
            });
          });
        },
        EM_ANIM_MS + maxDelay + 50,
      );
      emTimers.current.push(t);
    }
  }, [emMutatePhase, emMutateTarget]);

  const emHandleMutate = useCallback(() => {
    if (emMutatePhase !== "idle" || emSwitchPhase !== "idle") return;
    const available = EM_SECTIONS.map((_, i) => i).filter(
      (i) => !emMutated.has(i),
    );
    if (available.length === 0) return;
    const target = available[Math.floor(Math.random() * available.length)];
    setEmMutateTarget(target);
    setEmMutatePhase("out-start");
  }, [emMutatePhase, emSwitchPhase, emMutated]);

  const emLocalIdx = (colIdx: number, section: number) =>
    EM_SECTIONS[section].indexOf(colIdx);

  const emGetFill = (section: number) => {
    if (emMutated.has(section)) {
      if (emFading.has(section)) return EM_MUTATE_COLOR;
      return emHovered === section
        ? EM_SECTION_COLORS[section]
        : EM_SETTLED_COLOR;
    }
    return emHovered === section ? EM_SECTION_COLORS[section] : "white";
  };

  const emIsBusy = emSwitchPhase !== "idle" || emMutatePhase !== "idle";
  const emHoveredSection = emHovered !== null ? emHovered : null;
  const emIsMutatedSection =
    emHoveredSection !== null && emMutated.has(emHoveredSection);

  const active = selectedVault !== null;
  const trapHeight = 48;

  return (
    <div className="w-full h-screen bg-neutral-800 flex flex-col text-neutral-50 overflow-hidden relative">
      {/* Breadcrumb bar */}
      <div className="w-full px-8 py-3 flex items-center shrink-0 relative z-30">
        <div className="flex items-center gap-1.5 text-xs font-mono tracking-wider">
          <Link
            href="/vault"
            className="flex items-center gap-1.5 text-neutral-500 hover:text-neutral-300 transition-colors"
          >
            <BlackwallLogo size={16} fill="currentColor" />
            BLACKWALL
          </Link>
          <span className="text-neutral-600">&gt;</span>
          <span className="text-neutral-300">Core</span>
        </div>
      </div>

      {/* Top trapezoid + revealed panel — flush to top */}
      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center"
        ref={trapRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {/* Rectangular panel — revealed as trapezoid slides down */}
        <div
          className="overflow-hidden transition-all duration-600 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{
            width: active ? 240 : 220,
            maxHeight:
              isOpen && !active ? Math.max(vaults.length, 1) * 56 + 32 : 0,
            opacity: isOpen && !active ? 1 : 0,
          }}
        >
          <div className="bg-lime-400 flex flex-col py-3">
            {vaults.length === 0 && (
              <span className="text-neutral-950/40 text-[10px] tracking-widest font-mono text-center py-4">
                NO VAULTS AVAILABLE
              </span>
            )}
            {vaults.map((vault) => (
              <button
                key={vault.id}
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelect(vault);
                }}
                className="w-full py-3.5 px-6 flex items-center justify-between gap-4 hover:bg-lime-500/50 transition-colors cursor-pointer group"
              >
                <span className="text-sm tracking-[0.12em] font-mono text-neutral-950 transition-colors">
                  {vault.name}
                </span>
                <span className="text-[10px] tracking-wider font-mono text-neutral-950/50 group-hover:text-neutral-950/80 transition-colors">
                  {vault.itemCount} obj
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Top trapezoid tab */}
        <div
          onClick={active ? handleTerminate : undefined}
          onMouseEnter={() => active && setTerminateHover(true)}
          onMouseLeave={() => setTerminateHover(false)}
          className="relative flex items-center justify-center select-none transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{
            width: active ? 240 : 220,
            height: trapHeight,
            cursor: active ? "pointer" : "default",
          }}
        >
          <div
            className="absolute inset-0 transition-all duration-300"
            style={{
              clipPath: "polygon(0% 0%, 100% 0%, 90% 100%, 10% 100%)",
              background: active
                ? terminateHover
                  ? "rgba(220, 60, 60, 0.8)"
                  : "rgba(220, 60, 60, 0.15)"
                : isHovering
                  ? "rgb(163, 230, 53)"
                  : "rgb(115, 115, 115)",
            }}
          />
          <div
            className="absolute transition-all duration-300"
            style={{
              top: 0,
              left: 1,
              right: 1,
              bottom: 1,
              clipPath: "polygon(0% 0%, 100% 0%, 90% 100%, 10% 100%)",
              background: active
                ? terminateHover
                  ? "rgba(180, 40, 40, 0.7)"
                  : "rgba(120, 30, 30, 0.12)"
                : isHovering
                  ? "rgb(163, 230, 53)"
                  : "rgb(38, 38, 38)",
            }}
          />
          <span
            className="relative z-10 text-[11px] tracking-widest font-mono uppercase transition-colors duration-300"
            style={{
              color: active
                ? terminateHover
                  ? "rgba(255, 255, 255, 0.95)"
                  : "rgba(220, 60, 60, 0.35)"
                : isHovering
                  ? "rgb(23, 23, 23)"
                  : "rgb(163, 163, 163)",
            }}
          >
            {active ? "Terminate" : "Start Sim"}
          </span>
        </div>
      </div>

      {/* Connection curves — Terminate → panels */}
      {active && (
        <div
          className="absolute pointer-events-none"
          style={{ top: 48, left: 32, right: 32, height: CONN_H, zIndex: 35 }}
        >
          <svg
            className="absolute inset-0"
            width="100%"
            height="100%"
            viewBox={`0 0 ${CONN_VW} ${CONN_H}`}
            preserveAspectRatio="none"
          >
            {CONN_LINKS.map((c, i) => (
              <path
                key={`conn-${i}`}
                d={buildConnPath(c.src, c.dx)}
                fill="none"
                stroke="rgb(140,140,140)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
                style={{
                  opacity: breathing.has(i) ? 0.55 : 0.3,
                  transition: "opacity 1.5s ease-in-out",
                }}
              />
            ))}
          </svg>
          {CONN_SRC.map((x, i) => (
            <div
              key={`cs-${i}`}
              className="absolute"
              style={{
                left: `${(x / CONN_VW) * 100}%`,
                top: 0,
                width: 4,
                height: 4,
                marginLeft: -2,
                backgroundColor: "rgba(120,120,120,0.4)",
              }}
            />
          ))}
          {CONN_DST_L.map((x, i) => (
            <div
              key={`cl-${i}`}
              className="absolute"
              style={{
                left: `${(x / CONN_VW) * 100}%`,
                bottom: 2,
                width: 4,
                height: 4,
                marginLeft: -2,
                backgroundColor: "rgba(120,120,120,0.4)",
              }}
            />
          ))}
          {CONN_DST_R.map((x, i) => (
            <div
              key={`cr-${i}`}
              className="absolute"
              style={{
                left: `${(x / CONN_VW) * 100}%`,
                bottom: 2,
                width: 4,
                height: 4,
                marginLeft: -2,
                backgroundColor: "rgba(120,120,120,0.4)",
              }}
            />
          ))}
        </div>
      )}

      {/* Page body */}
      <div className="flex-1 min-h-0 flex flex-col gap-4 px-8 py-6 pt-16 pb-6">
        {/* Top row — two content panels */}
        <div className="flex-1 min-h-0 flex gap-4">
          {/* Left column — 60% */}
          <div className="flex flex-col" style={{ width: "60%" }}>
            <div
              ref={glitch.ref}
              className="rounded-lg border border-neutral-600 overflow-visible relative transition-colors duration-500 flex-1 min-h-0"
              style={{
                backgroundColor: !active ? "rgb(25, 5, 5)" : "rgb(48, 48, 48)",
                animation: terminateFlash
                  ? "terminateShake 0.6s ease-in-out"
                  : "none",
              }}
            >
              {/* Terminate flash overlay */}
              <div
                className="absolute inset-0 z-20 pointer-events-none transition-opacity duration-200 rounded-lg"
                style={{
                  backgroundColor: "rgb(220, 40, 40)",
                  opacity: terminateFlash ? 0.25 : 0,
                }}
              />

              {/* Secrets Exposed card — only when NOT active */}
              <div
                className="absolute inset-0 transition-opacity duration-500"
                style={{
                  opacity: !active ? 1 : 0,
                  pointerEvents: !active ? "auto" : "none",
                }}
              >
                <div
                  className="absolute inset-0 transition-opacity duration-500"
                  style={{ opacity: 1 }}
                >
                  <div
                    className="absolute rounded"
                    style={{
                      top: "3%",
                      left: "3%",
                      width: "55%",
                      height: "14%",
                      backgroundColor: "rgba(80, 10, 10, 0.04)",
                    }}
                  />
                  <div
                    className="absolute rounded"
                    style={{
                      top: "5%",
                      left: "40%",
                      width: "55%",
                      height: "12%",
                      backgroundColor: "rgba(100, 15, 10, 0.03)",
                    }}
                  />
                  <div
                    className="absolute rounded"
                    style={{
                      top: "14%",
                      left: "3%",
                      width: "35%",
                      height: "20%",
                      backgroundColor: "rgba(60, 8, 5, 0.05)",
                    }}
                  />
                  <div
                    className="absolute rounded"
                    style={{
                      top: "18%",
                      left: "28%",
                      width: "50%",
                      height: "15%",
                      backgroundColor: "rgba(90, 12, 8, 0.03)",
                    }}
                  />
                  <div
                    className="absolute rounded"
                    style={{
                      top: "22%",
                      left: "60%",
                      width: "36%",
                      height: "16%",
                      backgroundColor: "rgba(75, 8, 6, 0.04)",
                    }}
                  />
                  <div
                    className="absolute rounded"
                    style={{
                      top: "34%",
                      left: "5%",
                      width: "48%",
                      height: "12%",
                      backgroundColor: "rgba(85, 10, 8, 0.04)",
                    }}
                  />
                  <div
                    className="absolute rounded"
                    style={{
                      top: "38%",
                      left: "35%",
                      width: "60%",
                      height: "14%",
                      backgroundColor: "rgba(70, 8, 8, 0.03)",
                    }}
                  />
                  <div
                    className="absolute rounded"
                    style={{
                      top: "48%",
                      left: "3%",
                      width: "40%",
                      height: "16%",
                      backgroundColor: "rgba(65, 7, 5, 0.05)",
                    }}
                  />
                  <div
                    className="absolute rounded"
                    style={{
                      top: "52%",
                      left: "32%",
                      width: "42%",
                      height: "12%",
                      backgroundColor: "rgba(95, 12, 10, 0.03)",
                    }}
                  />
                  <div
                    className="absolute rounded"
                    style={{
                      top: "50%",
                      left: "58%",
                      width: "38%",
                      height: "18%",
                      backgroundColor: "rgba(80, 10, 6, 0.04)",
                    }}
                  />
                  <div
                    className="absolute rounded"
                    style={{
                      top: "66%",
                      left: "3%",
                      width: "60%",
                      height: "11%",
                      backgroundColor: "rgba(70, 8, 5, 0.04)",
                    }}
                  />
                  <div
                    className="absolute rounded"
                    style={{
                      top: "68%",
                      left: "45%",
                      width: "50%",
                      height: "14%",
                      backgroundColor: "rgba(90, 10, 8, 0.03)",
                    }}
                  />
                  <div
                    className="absolute rounded"
                    style={{
                      top: "78%",
                      left: "3%",
                      width: "45%",
                      height: "13%",
                      backgroundColor: "rgba(60, 6, 5, 0.04)",
                    }}
                  />
                  <div
                    className="absolute rounded"
                    style={{
                      top: "80%",
                      left: "38%",
                      width: "58%",
                      height: "10%",
                      backgroundColor: "rgba(85, 10, 8, 0.03)",
                    }}
                  />
                  <div
                    className="absolute rounded"
                    style={{
                      top: "88%",
                      left: "8%",
                      width: "50%",
                      height: "10%",
                      backgroundColor: "rgba(75, 8, 6, 0.04)",
                    }}
                  />
                </div>
                <div className="absolute inset-0 z-10 flex items-center justify-center px-8">
                  <div className="flex gap-6 max-w-lg w-full items-end">
                    <div
                      className="shrink-0 relative"
                      style={{ width: 120, height: 196 }}
                    >
                      <svg
                        className="w-full h-full"
                        viewBox="90 70 220 260"
                        fill="rgba(180, 30, 30, 0.25)"
                        preserveAspectRatio="xMidYMax meet"
                      >
                        <path d="M166 71.764c-.943.134-3.771.513-6.286.842-18.38 2.406-33.052 11.131-45.923 27.309-15.004 18.86-20.27 34.381-20.287 59.799-.015 22.088 2.021 29.262 13.543 47.715 21.987 35.213 22.574 58.624 2.544 101.428-5.398 11.536-8.417 18.732-8.084 19.27.151.244 25.058.444 55.349.444h55.074l.376-2.714c2.028-14.618 5.851-23.858 12.785-30.901 5.013-5.091 7.899-5.535 24.407-3.752 27.238 2.943 33.735-.214 34.819-16.918.501-7.723.648-8.191 3.675-11.65 3.9-4.456 4.506-6.695 2.853-10.538l-1.275-2.963 1.501-1.181c4.053-3.188 4.901-6.694 3.184-13.168-1.141-4.304-.585-5.265 4.611-7.968 10.62-5.525 10.536-7.647-.946-23.987-11.658-16.59-12.887-19.972-11.02-30.318 2.351-13.033 1.757-21.777-2.622-38.587-9.223-35.401-34.106-53.193-85.421-61.073-5.717-.878-28.929-1.647-32.857-1.089" />
                      </svg>
                      <svg
                        className="absolute left-1/2 -translate-x-1/2"
                        style={{
                          width: 52,
                          height: 52,
                          bottom: "24%",
                          animation: "lockFadeOut 2s ease-in-out infinite",
                        }}
                        viewBox="0 0 32 32"
                        fill="none"
                        stroke="rgb(200, 50, 50)"
                        strokeWidth="1.2"
                      >
                        <path
                          d="M17.5,21.5c0,0.704-0.487,1.29-1.14,1.452V25c0,0.199-0.161,0.36-0.36,0.36s-0.36-0.161-0.36-0.36v-2.048c-0.654-0.162-1.14-0.748-1.14-1.452c0-0.828,0.672-1.5,1.5-1.5C16.828,20,17.5,20.672,17.5,21.5z M26.355,13v18c0,0.196-0.159,0.355-0.355,0.355H6c-0.196,0-0.355-0.159-0.355-0.355V13c0-0.196,0.159-0.355,0.355-0.355h4.64V6c0-2.956,2.404-5.36,5.36-5.36c2.955,0,5.36,2.404,5.36,5.36v6.645H26C26.196,12.645,26.355,12.804,26.355,13z M11.359,12.645h9.28V6c0-2.559-2.081-4.64-4.64-4.64S11.36,3.441,11.36,6L11.359,12.645z M6.355,13.355v17.289h19.289V13.355H6.355z"
                          fill="rgb(200, 50, 50)"
                        />
                      </svg>
                      <svg
                        className="absolute left-1/2 -translate-x-1/2"
                        style={{
                          width: 52,
                          height: 52,
                          bottom: "24%",
                          animation: "unlockFadeIn 2s ease-in-out infinite",
                        }}
                        viewBox="0 0 32 32"
                        fill="none"
                        stroke="rgb(200, 50, 50)"
                        strokeWidth="1.2"
                      >
                        <path
                          d="M14.5,21.5c0-0.828,0.672-1.5,1.5-1.5c0.828,0,1.5,0.672,1.5,1.5c0,0.704-0.487,1.29-1.14,1.452V25c0,0.199-0.161,0.36-0.36,0.36s-0.36-0.161-0.36-0.36v-2.048C14.986,22.79,14.5,22.204,14.5,21.5z M26.355,13v18c0,0.196-0.159,0.355-0.355,0.355H6c-0.196,0-0.355-0.159-0.355-0.355V13c0-0.196,0.159-0.355,0.355-0.355h4.64V6c0-2.956,2.404-5.36,5.36-5.36S21.36,3.044,21.36,6h-0.72c0-2.559-2.081-4.64-4.64-4.64S11.36,3.442,11.36,6v6.645H26C26.196,12.645,26.355,12.804,26.355,13z M25.645,13.355H6.355v17.289h19.289V13.355H25.645z"
                          fill="rgb(200, 50, 50)"
                        />
                      </svg>
                    </div>
                    <div className="flex-1 flex flex-col gap-2">
                      <div className="flex items-center">
                        <div
                          className="flex-1 px-4 py-2"
                          style={{
                            backgroundColor: "rgba(180, 30, 30, 0.25)",
                          }}
                        >
                          <span
                            className="text-[10px] tracking-widest font-mono uppercase"
                            style={{ color: "rgb(220, 60, 60)" }}
                          >
                            {postSecureTerminate
                              ? "Environment Unsecured"
                              : "Data Unscrambled"}
                          </span>
                        </div>
                        <div className="w-fit flex items-center gap-1.5 px-4">
                          <BlackwallLogo size={12} fill="rgb(220, 60, 60)" />
                          <span
                            className="text-[9px] tracking-widest font-mono uppercase"
                            style={{ color: "rgb(220, 60, 60)" }}
                          >
                            Blackwall
                          </span>
                        </div>
                      </div>
                      <div
                        className="flex flex-col gap-1 px-4 py-4 border"
                        style={{ borderColor: "rgba(220, 60, 60, 0.2)" }}
                      >
                        <h2
                          className="text-3xl font-unique tracking-wide"
                          style={{ color: "rgb(200, 50, 50)" }}
                        >
                          {postSecureTerminate
                            ? "Environment Killed"
                            : "Secrets Exposed"}
                        </h2>
                        <span
                          className="text-[9px] tracking-widest font-mono uppercase"
                          style={{ color: "rgba(200, 50, 50, 0.5)" }}
                        >
                          {agentSummary ||
                            "Warning: Critical data exposure detected"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Scramble document — only when active */}
              <div
                className="absolute inset-0 z-10 overflow-hidden rounded-lg transition-opacity duration-500"
                style={{
                  opacity: active ? 1 : 0,
                  pointerEvents: active ? "auto" : "none",
                }}
              >
                <div
                  className="w-full h-full overflow-y-auto scrollbar-hide"
                  style={{
                    paddingTop: "4.5rem",
                    paddingLeft: "10rem",
                    paddingRight: "10rem",
                  }}
                >
                  <ScanLine active={isScanning} />
                  {content.length > 0 ? (
                    content.map((block, i) =>
                      renderBlock(
                        block,
                        i,
                        resetKey,
                        phase === "scrambling" ||
                          phase === "exposed" ||
                          phase === "settled",
                        abstractions,
                        phase === "exposed",
                        phase === "settled",
                        isScanning,
                      ),
                    )
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
                      {jobStatus === "processing" ? (
                        <>
                          <div
                            className="w-1.5 h-1.5 rounded-full bg-lime-500"
                            style={{
                              animation: "loadBlink 1.2s ease-in-out infinite",
                            }}
                          />
                          <span className="text-neutral-500 text-xs font-mono tracking-widest uppercase">
                            Redaction in progress...
                          </span>
                        </>
                      ) : jobStatus === "failed" ? (
                        <span className="text-red-500 text-xs font-mono tracking-widest uppercase">
                          Redaction failed
                        </span>
                      ) : (
                        <span className="text-neutral-600 text-xs font-mono tracking-widest uppercase">
                          No document loaded
                        </span>
                      )}
                    </div>
                  )}
                </div>
                {phase === "loading" && (
                  <div className="absolute inset-0 z-30 rounded-lg overflow-hidden">
                    <div
                      className="absolute inset-0"
                      style={{
                        backdropFilter: "blur(20px)",
                        WebkitBackdropFilter: "blur(20px)",
                        backgroundColor: "rgba(0, 0, 0, 0.15)",
                      }}
                    />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div
                        className="bg-white/5 backdrop-blur-sm rounded-lg border border-white/10 flex flex-col items-center gap-6"
                        style={{
                          paddingTop: "4.5rem",
                          paddingBottom: "3rem",
                          paddingLeft: "5rem",
                          paddingRight: "5rem",
                        }}
                      >
                        <svg
                          width={80}
                          height={80 * (100 / 120)}
                          viewBox="0 0 120 100"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          {[
                            { x: 50, y: 0, w: 50, h: 12 },
                            { x: 0, y: 12, w: 50, h: 20 },
                            { x: 50, y: 32, w: 50, h: 28 },
                            { x: 0, y: 60, w: 50, h: 40 },
                          ].map((r, i) => (
                            <rect
                              key={i}
                              x={r.x}
                              y={r.y}
                              width={r.w}
                              height={r.h}
                              fill="rgb(163, 163, 163)"
                              style={{
                                transformOrigin: `${r.x}px ${r.y + r.h / 2}px`,
                                transform: "scaleX(0)",
                                animation: `logoBarFill 0.5s ease-out ${i * 0.6}s forwards`,
                              }}
                            />
                          ))}
                        </svg>
                        <div className="flex items-center gap-2">
                          <div
                            className="w-1.5 h-1.5 rounded-full bg-neutral-400"
                            style={{
                              animation: "loadBlink 1.2s ease-in-out infinite",
                            }}
                          />
                          <span className="text-neutral-500 text-xs font-mono tracking-wider">
                            document.link establishing
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
          {/* Right column — 40% */}
          <div className="flex flex-col" style={{ width: "40%" }}>
            <div
              className="rounded-lg border border-neutral-600 flex flex-col overflow-hidden flex-1 min-h-0"
              style={{ backgroundColor: "rgb(48, 48, 48)" }}
            >
              <div className="flex-1 flex items-center justify-center min-h-0">
                <AnimatePresence mode="wait">
                  {!devilDead ? (
                    <motion.div
                      key="devil"
                      initial={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.3 }}
                    >
                      <DevilHead
                        dissolving={devilDissolving}
                        laughing={phase === "scrambling" && carouselIdx === 1}
                      />
                    </motion.div>
                  ) : terminateKilled ? (
                    <motion.div
                      key="slayed"
                      className="flex flex-col items-center gap-3"
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.6, ease: "easeOut" }}
                    >
                      <span
                        className="text-neutral-100 tracking-widest uppercase"
                        style={{
                          fontFamily: "var(--font-unique)",
                          fontSize: "2.4rem",
                        }}
                      >
                        Daemon Slayed
                      </span>
                    </motion.div>
                  ) : postSecureTerminate ? (
                    <motion.div
                      key="datawipe"
                      className="flex flex-col items-center gap-3"
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.6, ease: "easeOut" }}
                    >
                      <span
                        className="text-neutral-100 tracking-widest uppercase"
                        style={{
                          fontFamily: "var(--font-unique)",
                          fontSize: "2.4rem",
                        }}
                      >
                        Data.Wipe
                      </span>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="secure"
                      className="flex flex-col items-center gap-5"
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.6, ease: "easeOut" }}
                    >
                      <span
                        className="text-neutral-100 tracking-widest uppercase"
                        style={{
                          fontFamily: "var(--font-unique)",
                          fontSize: "2.4rem",
                        }}
                      >
                        Secure
                      </span>
                      <div
                        className="flex shadow-2xl cursor-pointer"
                        onClick={handleSecure}
                      >
                        <div
                          className="bg-white flex flex-col justify-between p-4"
                          style={{ width: 140, height: 90 }}
                        >
                          <span className="text-[7px] tracking-widest text-neutral-400 font-mono uppercase">
                            INSTA_00_STG01-1
                          </span>
                          <span className="text-2xl font-medium text-neutral-900 leading-tight">
                            Save
                          </span>
                        </div>
                        <div
                          className="bg-white flex flex-col justify-between p-4 border-l border-neutral-200"
                          style={{ width: 100, height: 90 }}
                        >
                          <span className="text-[7px] tracking-widest text-neutral-400 font-mono">
                            SGQA_RF_00
                          </span>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/download--01.svg"
                            alt=""
                            className="w-12 h-12 self-center"
                            style={{ marginTop: 10 }}
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              {active && (
                <div className="shrink-0 border-t border-neutral-600/50 h-10 relative overflow-hidden">
                  <AnimatePresence mode="wait">
                    {phase === "loading" && loadSlide === 0 && (
                      <motion.div
                        key="load-await"
                        className="absolute inset-0 flex items-center px-5 gap-2.5"
                        initial={{ y: 8, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -8, opacity: 0 }}
                        transition={{ duration: 0.25, ease: "easeInOut" }}
                      >
                        <div className="flex space-x-1 items-center">
                          {[0, 1, 2].map((i) => (
                            <motion.div
                              key={i}
                              className="bg-neutral-400 rounded-full h-1.5 w-1.5"
                              animate={{
                                y: [0, -1, 0],
                                opacity: [0.35, 0.7, 0.35],
                              }}
                              transition={{
                                duration: 1.8,
                                repeat: Infinity,
                                ease: "easeInOut",
                                delay: i * 0.22,
                              }}
                            />
                          ))}
                        </div>
                        <span className="text-[10px] tracking-widest font-mono uppercase text-neutral-500">
                          Awaiting Scrambled Doc
                        </span>
                      </motion.div>
                    )}

                    {phase === "loading" && loadSlide === 1 && (
                      <motion.div
                        key="load-upload"
                        className="absolute inset-0 flex items-center px-5 gap-2"
                        initial={{ y: 8, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -8, opacity: 0 }}
                        transition={{ duration: 0.25, ease: "easeInOut" }}
                      >
                        <motion.div
                          className="bg-neutral-400 rounded-full h-1.5 w-1.5 shrink-0"
                          animate={{ opacity: [0.35, 0.7, 0.35] }}
                          transition={{
                            duration: 1.8,
                            repeat: Infinity,
                            ease: "easeInOut",
                          }}
                        />
                        <span className="text-[10px] font-mono text-neutral-300 shrink-0">
                          Biopsy.md
                        </span>
                        <span className="text-[10px] font-mono text-neutral-500 tracking-tight shrink-0">
                          [
                          {Array.from({ length: UPLOAD_SEGMENTS }, (_, i) =>
                            i < loadFilled ? "⣿" : "⣀",
                          ).join("")}
                          ]
                        </span>
                        <span className="text-[10px] font-mono text-neutral-400 shrink-0">
                          {Math.min(
                            (loadFilled / UPLOAD_SEGMENTS) * UPLOAD_TOTAL_MB,
                            UPLOAD_TOTAL_MB,
                          ).toFixed(2)}
                          MB / {UPLOAD_TOTAL_MB}MB Uploading
                        </span>
                      </motion.div>
                    )}

                    {phase === "scrambling" && carouselIdx === 0 && (
                      <motion.div
                        key="scr-await"
                        className="absolute inset-0 flex items-center px-5 gap-2.5"
                        initial={{ y: 8, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -8, opacity: 0 }}
                        transition={{ duration: 0.25, ease: "easeInOut" }}
                      >
                        <div className="flex space-x-1 items-center">
                          {[0, 1, 2].map((i) => (
                            <motion.div
                              key={i}
                              className="bg-neutral-400 rounded-full h-1.5 w-1.5"
                              animate={{
                                y: [0, -1, 0],
                                opacity: [0.35, 0.7, 0.35],
                              }}
                              transition={{
                                duration: 1.8,
                                repeat: Infinity,
                                ease: "easeInOut",
                                delay: i * 0.22,
                              }}
                            />
                          ))}
                        </div>
                        <span className="text-[10px] tracking-widest font-mono uppercase text-neutral-500">
                          Awaiting Scrambled Doc
                        </span>
                      </motion.div>
                    )}

                    {phase === "scrambling" && carouselIdx === 1 && (
                      <motion.div
                        key="scr-taunt"
                        className="absolute inset-0 flex items-center px-5 gap-2.5"
                        initial={{ y: 8, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -8, opacity: 0 }}
                        transition={{ duration: 0.25, ease: "easeInOut" }}
                      >
                        <div className="flex space-x-1 items-center">
                          {[0, 1, 2].map((i) => (
                            <motion.div
                              key={i}
                              className="bg-neutral-400 rounded-full h-1.5 w-1.5"
                              animate={{
                                y: [0, -1, 0],
                                opacity: [0.35, 0.7, 0.35],
                              }}
                              transition={{
                                duration: 1.8,
                                repeat: Infinity,
                                ease: "easeInOut",
                                delay: i * 0.22,
                              }}
                            />
                          ))}
                        </div>
                        <span className="text-[10px] tracking-widest font-mono uppercase text-neutral-400">
                          You&apos;re Toast
                        </span>
                      </motion.div>
                    )}

                    {phase === "exposed" && (
                      <motion.div
                        key="unscrambling"
                        className="absolute inset-0 flex items-center px-5 gap-2.5"
                        initial={{ y: 8, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -8, opacity: 0 }}
                        transition={{ duration: 0.25, ease: "easeInOut" }}
                      >
                        <div className="flex space-x-1 items-center">
                          {[0, 1, 2].map((i) => (
                            <motion.div
                              key={i}
                              className="rounded-full h-1.5 w-1.5"
                              style={{ backgroundColor: "rgb(163, 230, 53)" }}
                              animate={{
                                y: [0, -1, 0],
                                opacity: [0.35, 0.7, 0.35],
                              }}
                              transition={{
                                duration: 1.8,
                                repeat: Infinity,
                                ease: "easeInOut",
                                delay: i * 0.22,
                              }}
                            />
                          ))}
                        </div>
                        <span
                          className="text-[10px] tracking-widest font-mono uppercase"
                          style={{ color: "rgb(163, 230, 53)" }}
                        >
                          Unscrambling
                        </span>
                      </motion.div>
                    )}

                    {phase === "settled" && (
                      <motion.div
                        key="failed"
                        className="absolute inset-0 flex items-center px-5 gap-2.5"
                        initial={{ y: 8, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -8, opacity: 0 }}
                        transition={{ duration: 0.25, ease: "easeInOut" }}
                      >
                        <div className="w-1.5 h-1.5 rounded-full bg-neutral-300" />
                        <span className="text-[10px] tracking-widest font-mono uppercase text-neutral-300">
                          Couldn&apos;t Unscramble
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </div>

          <style>{`
          @keyframes lockFadeOut {
            0%, 40% { opacity: 1; }
            50%, 90% { opacity: 0; }
            100% { opacity: 1; }
          }
          @keyframes unlockFadeIn {
            0%, 40% { opacity: 0; }
            50%, 90% { opacity: 1; }
            100% { opacity: 0; }
          }
          @keyframes logoBarFill {
            from { transform: scaleX(0); }
            to { transform: scaleX(1); }
          }
          @keyframes loadBlink {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.15; }
          }
          @keyframes devilJawScream {
            0% { transform: translateY(0); }
            40% { transform: translateY(18px); }
            100% { transform: translateY(24px); }
          }
          @keyframes devilDissolve {
            0% { opacity: 1; }
            50% { opacity: 0.5; transform: translateY(-30px); }
            100% { opacity: 0; transform: translateY(-60px); }
          }
          @keyframes devilLaugh {
            0% { transform: translateY(0); }
            12% { transform: translateY(8px); }
            24% { transform: translateY(1px); }
            36% { transform: translateY(11px); }
            48% { transform: translateY(2px); }
            60% { transform: translateY(7px); }
            72% { transform: translateY(1px); }
            84% { transform: translateY(4px); }
            100% { transform: translateY(0); }
          }
          @keyframes terminateShake {
            0% { transform: translate(0, 0); }
            10% { transform: translate(-3px, 1px); }
            20% { transform: translate(2px, -2px); }
            30% { transform: translate(-2px, 0px); }
            40% { transform: translate(3px, 2px); }
            50% { transform: translate(-1px, -1px); }
            60% { transform: translate(2px, 1px); }
            70% { transform: translate(-2px, -1px); }
            80% { transform: translate(1px, 1px); }
            90% { transform: translate(-1px, 0px); }
            100% { transform: translate(0, 0); }
          }
          @keyframes runwayBlink {
            0%, 100% { opacity: 0.12; }
            20% { opacity: 0.9; }
            40% { opacity: 0.12; }
          }
        `}</style>
        </div>
      </div>

      {/* System.View trapezoid — absolute at page bottom, under left 60% */}
      {!analyzeOpen && (
        <div
          className="absolute bottom-0 z-40 flex flex-col items-center"
          style={{
            left: "calc(32px + (100% - 64px - 16px) * 0.3)",
            transform: "translateX(-50%)",
          }}
          onMouseEnter={() => setAnalyzeHover(true)}
          onMouseLeave={() => setAnalyzeHover(false)}
        >
          <div
            onClick={() => {
              setAnalyzeOpen(true);
              setAnalyzeHover(false);
            }}
            className="relative flex items-center justify-center select-none cursor-pointer"
            style={{ width: 240, height: 32 }}
          >
            <div
              className="absolute inset-0 transition-all duration-300"
              style={{
                clipPath: "polygon(8% 0%, 92% 0%, 100% 100%, 0% 100%)",
                background: analyzeHover
                  ? "rgb(245, 245, 245)"
                  : "rgb(115, 115, 115)",
              }}
            />
            <div
              className="absolute transition-all duration-300"
              style={{
                top: 1,
                left: 1,
                right: 1,
                bottom: 0,
                clipPath: "polygon(8% 0%, 92% 0%, 100% 100%, 0% 100%)",
                background: analyzeHover
                  ? "rgb(255, 255, 255)"
                  : "rgb(38, 38, 38)",
              }}
            />
            <span
              className="relative z-10 text-[10px] tracking-widest font-mono uppercase transition-colors duration-300"
              style={{
                color: analyzeHover ? "rgb(23, 23, 23)" : "rgb(163, 163, 163)",
              }}
            >
              System.View
            </span>
          </div>
          <div
            className="overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{
              width: 240,
              maxHeight: analyzeHover ? 10 : 0,
              opacity: analyzeHover ? 1 : 0,
            }}
          >
            <div className="bg-white h-2.5 w-full" />
          </div>
        </div>
      )}

      {/* Connection.Check trapezoid — absolute at page bottom, under right 40% */}
      {!connOpen && (
        <div
          className="absolute bottom-0 z-40 flex flex-col items-center"
          style={{
            right: "calc(32px + (100% - 64px - 16px) * 0.2)",
            transform: "translateX(50%)",
          }}
          onMouseEnter={() => setConnHover(true)}
          onMouseLeave={() => setConnHover(false)}
        >
          <div
            onClick={() => {
              setConnOpen(true);
              setConnHover(false);
            }}
            className="relative flex items-center justify-center select-none cursor-pointer"
            style={{ width: 200, height: 32 }}
          >
            <div
              className="absolute inset-0 transition-all duration-300"
              style={{
                clipPath: "polygon(8% 0%, 92% 0%, 100% 100%, 0% 100%)",
                background: connHover
                  ? "rgb(245, 245, 245)"
                  : "rgb(115, 115, 115)",
              }}
            />
            <div
              className="absolute transition-all duration-300"
              style={{
                top: 1,
                left: 1,
                right: 1,
                bottom: 0,
                clipPath: "polygon(8% 0%, 92% 0%, 100% 100%, 0% 100%)",
                background: connHover
                  ? "rgb(255, 255, 255)"
                  : "rgb(38, 38, 38)",
              }}
            />
            <span
              className="relative z-10 text-[10px] tracking-widest font-mono uppercase transition-colors duration-300"
              style={{
                color: connHover ? "rgb(23, 23, 23)" : "rgb(163, 163, 163)",
              }}
            >
              Connection.Check
            </span>
          </div>
          <div
            className="overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{
              width: 200,
              maxHeight: connHover ? 10 : 0,
              opacity: connHover ? 1 : 0,
            }}
          >
            <div className="bg-white h-2.5 w-full" />
          </div>
        </div>
      )}

      {saving && (
        <>
          <style>{`
            @keyframes saveParticle {
              0% { transform: translateX(0); opacity: 0; }
              8% { opacity: 1; }
              85% { opacity: 1; }
              100% { transform: translateX(160px); opacity: 0; }
            }
            @keyframes saveDot {
              0%, 20% { opacity: 0; }
              40%, 60% { opacity: 1; }
              80%, 100% { opacity: 0; }
            }
            @keyframes saveFadeIn {
              from { opacity: 0; transform: translateY(6px); }
              to { opacity: 1; transform: translateY(0); }
            }
          `}</style>
          <div className="fixed inset-0 z-50 bg-neutral-950 flex flex-col items-center justify-center gap-10">
            <div className="text-lime-400 text-[11px] font-mono tracking-widest uppercase">
              Downloading
              <span
                style={{ animation: "saveDot 1.4s ease-in-out infinite 0s" }}
              >
                .
              </span>
              <span
                style={{ animation: "saveDot 1.4s ease-in-out infinite 0.25s" }}
              >
                .
              </span>
              <span
                style={{ animation: "saveDot 1.4s ease-in-out infinite 0.5s" }}
              >
                .
              </span>
            </div>

            <div className="flex items-center gap-10">
              <svg viewBox="0 0 40 80" width="48" height="96">
                <circle
                  cx="20"
                  cy="12"
                  r="8"
                  fill="none"
                  stroke="rgb(163,230,53)"
                  strokeWidth="1"
                />
                <rect
                  x="10"
                  y="24"
                  width="20"
                  height="24"
                  rx="2"
                  fill="none"
                  stroke="rgb(163,230,53)"
                  strokeWidth="1"
                />
                <rect
                  x="12"
                  y="52"
                  width="6"
                  height="20"
                  rx="2"
                  fill="none"
                  stroke="rgb(163,230,53)"
                  strokeWidth="1"
                />
                <rect
                  x="22"
                  y="52"
                  width="6"
                  height="20"
                  rx="2"
                  fill="none"
                  stroke="rgb(163,230,53)"
                  strokeWidth="1"
                />
              </svg>

              <div className="relative" style={{ width: 160, height: 6 }}>
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className="absolute top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-lime-400"
                    style={{
                      left: 0,
                      animation: `saveParticle 1.6s linear infinite ${i * 0.26}s`,
                    }}
                  />
                ))}
              </div>

              <svg viewBox="0 0 40 80" width="48" height="96">
                <circle cx="20" cy="12" r="8" fill="rgb(163,230,53)" />
                <rect
                  x="10"
                  y="24"
                  width="20"
                  height="24"
                  rx="2"
                  fill="rgb(163,230,53)"
                />
                <rect
                  x="12"
                  y="52"
                  width="6"
                  height="20"
                  rx="2"
                  fill="rgb(163,230,53)"
                />
                <rect
                  x="22"
                  y="52"
                  width="6"
                  height="20"
                  rx="2"
                  fill="rgb(163,230,53)"
                />
              </svg>
            </div>

            <div className="text-center space-y-2 h-12">
              {savePhase >= 1 && (
                <p
                  className="text-lime-400 text-[11px] font-mono tracking-widest uppercase"
                  style={{ animation: "saveFadeIn 400ms ease-out" }}
                >
                  Secure File Saved
                </p>
              )}
              {savePhase >= 2 && (
                <p
                  className="text-neutral-500 text-[11px] font-mono tracking-widest"
                  style={{ animation: "saveFadeIn 400ms ease-out" }}
                >
                  Maximised context minimised risk
                </p>
              )}
            </div>
          </div>
        </>
      )}
      <SystemViewPanel
        open={analyzeOpen}
        onClose={() => setAnalyzeOpen(false)}
        logs={agentLogs}
      />

      <ConnCheckPanel
        open={connOpen}
        onClose={() => setConnOpen(false)}
        stats={technicalStats}
      />
    </div>
  );
};

export default function Page() {
  return (
    <React.Suspense fallback={<div>Loading...</div>}>
      <CorePage />
    </React.Suspense>
  );
}
