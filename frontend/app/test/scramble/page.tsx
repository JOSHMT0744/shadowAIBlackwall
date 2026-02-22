"use client";

import React, { useEffect, useState } from "react";

// ── Content & types ──────────────────────────────────────────────────────────

type Block =
  | { type: "title"; text: string }
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "p"; text: string }
  | { type: "list"; items: string[] };

const CONTENT: Block[] = [
  {
    type: "title",
    text: "{{Cash flow}} and liquidity forecast",
  },
  { type: "h2", text: "Executive Summary" },
  {
    type: "p",
    text: "Acme Equity closed Q3 2025 with a **strong {{cash}} position of €18.4M**, reflecting stable revenue growth and disciplined expense management.",
  },
  {
    type: "p",
    text: "While revenue has remained consistent with projections, **operating expenses increased by 7% QoQ**, driven by higher marketing spend related to the launch of new products.",
  },
  {
    type: "p",
    text: "Liquidity remains healthy, with **7.8 months of runway** at the current burn rate. However, upcoming capital expenditures and a planned office expansion in {{Berlin}} are expected to reduce liquidity to **5.5 months by mid-Q2 2026**, unless offset by increased revenue or external financing.",
  },
  { type: "h2", text: "{{Financial}} Overview" },
  { type: "h3", text: "Revenue Performance" },
  {
    type: "p",
    text: "Q3 2025 revenue totaled €9.2M, a 4% increase year-over-year and in line with management's forecasts. The primary drivers of growth were continued expansion in the DACH region and successful upselling to existing institutional clients. Recurring revenue accounted for 82% of total revenue, underscoring the stability of the business model.",
  },
  { type: "h3", text: "Expense breakdown" },
  {
    type: "p",
    text: "Operating expenses for the quarter reached €7.1M, up from €6.6M in Q2 2025. The main contributors to this increase were:",
  },
  {
    type: "list",
    items: [
      "**Personnel costs:** Up 9% QoQ, reflecting the addition of {{12 FTEs}} in engineering and product management.",
      "**Marketing and sales:** Increased by 11% due to the launch campaign for the AI-driven portfolio analysis tool.",
      "**General and administrative:** Remained stable, with minor increases related to legal and compliance costs.",
    ],
  },
];

const ABSTRACTIONS: Record<string, string> = {
  "Cash flow": "Financial Metric",
  cash: "currency",
  Berlin: "German City",
  Financial: "Monetary",
  "12 FTEs": "employee count",
};

// ── Scramble engine ──────────────────────────────────────────────────────────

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
  maxWidth: "1ch" | "0";
};

function ScrambleSpan({
  original,
  abstraction,
  active,
}: {
  original: string;
  abstraction: string;
  active: boolean;
}) {
  const [slots, setSlots] = useState<Slot[]>(() =>
    original.split("").map((ch) => ({
      char: ch,
      blacked: false,
      maxWidth: "1ch" as const,
    })),
  );

  useEffect(() => {
    if (!active) {
      setSlots(
        original.split("").map((ch) => ({
          char: ch,
          blacked: false,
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
            n[idx] = { ...n[idx], blacked: false };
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
            backgroundColor: s.blacked ? "rgb(23,23,23)" : "transparent",
            color: s.blacked ? "rgb(23,23,23)" : "inherit",
            transition:
              "max-width 250ms ease, background-color 80ms ease, color 80ms ease",
          }}
        >
          {s.char === " " ? "\u00A0" : s.char}
        </span>
      ))}
    </span>
  );
}

// ── Text parsers ──────────────────────────────────────────────────────────────

function parseBoldSegment(text: string, keyPrefix: string): React.ReactNode[] {
  return text.split(/(\*\*.*?\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong
        key={`${keyPrefix}-b${i}`}
        className="font-semibold text-neutral-900"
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
): React.ReactNode[] {
  const rawSegments = text.split(/({{.*?}})/g);
  const segments = mergeAdjacentScrambles(rawSegments);

  return segments.flatMap((seg, i): React.ReactNode[] => {
    if (seg.startsWith("{{") && seg.endsWith("}}")) {
      const phrase = seg.slice(2, -2);
      const abs = ABSTRACTIONS[phrase] ?? phrase;
      return [
        <ScrambleSpan
          key={`${keyPrefix}-s${i}-${resetKey}`}
          original={phrase}
          abstraction={abs}
          active={scrambleActive}
        />,
      ];
    }
    return parseBoldSegment(seg, `${keyPrefix}-${i}`);
  });
}

// ── Block renderer ────────────────────────────────────────────────────────────

function renderBlock(
  block: Block,
  i: number,
  resetKey: number,
  scrambleActive: boolean,
) {
  switch (block.type) {
    case "title":
      return (
        <h1
          key={i}
          className="text-[2.25rem] leading-tight font-bold text-neutral-900 mb-6"
        >
          {parseText(block.text, `t${i}`, resetKey, scrambleActive)}
        </h1>
      );
    case "h2":
      return (
        <h2
          key={i}
          className="text-2xl font-semibold text-neutral-900 mt-10 mb-3"
        >
          {parseText(block.text, `h2${i}`, resetKey, scrambleActive)}
        </h2>
      );
    case "h3":
      return (
        <h3
          key={i}
          className="text-lg font-semibold text-neutral-900 mt-7 mb-2"
        >
          {parseText(block.text, `h3${i}`, resetKey, scrambleActive)}
        </h3>
      );
    case "p":
      return (
        <p
          key={i}
          className="text-[0.95rem] leading-relaxed text-neutral-700 mb-4"
        >
          {parseText(block.text, `p${i}`, resetKey, scrambleActive)}
        </p>
      );
    case "list":
      return (
        <ul key={i} className="list-disc pl-6 mb-4 space-y-2">
          {block.items.map((item, j) => (
            <li
              key={j}
              className="text-[0.95rem] leading-relaxed text-neutral-700"
            >
              {parseText(item, `l${i}-${j}`, resetKey, scrambleActive)}
            </li>
          ))}
        </ul>
      );
  }
}

// ── Page ──────────────────────────────────────────────────────────────────────

type PagePhase = "loading" | "fading" | "scrambling";

export default function ScramblePage() {
  const [phase, setPhase] = useState<PagePhase>("loading");
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPhase("fading");
    }, 2000);
    return () => clearTimeout(timer);
  }, [resetKey]);

  const handleFadeEnd = (e: React.TransitionEvent) => {
    if (e.propertyName === "opacity" && phase === "fading") {
      setPhase("scrambling");
    }
  };

  const handleReset = () => {
    setPhase("loading");
    setResetKey((k) => k + 1);
  };

  const glassVisible = phase === "loading" || phase === "fading";

  return (
    <div className="w-full h-screen flex flex-col p-12 bg-neutral-200 items-center">
      <div className="mb-4 shrink-0">
        <button
          onClick={handleReset}
          className="px-4 py-2 text-sm font-medium bg-neutral-900 text-neutral-50 rounded hover:bg-neutral-700 transition-colors"
        >
          Reset Document
        </button>
      </div>

      <div className="relative w-xl flex-1 min-h-0 rounded-lg shadow-2xl overflow-hidden">
        {/* Document content */}
        <div className="absolute inset-0 overflow-y-auto scrollbar-hide bg-white p-10">
          {CONTENT.map((block, i) =>
            renderBlock(block, i, resetKey, phase === "scrambling"),
          )}
        </div>

        {/* Glass overlay — fades out when transitioning */}
        {glassVisible && (
          <div
            className="absolute inset-0 z-30"
            style={{
              opacity: phase === "fading" ? 0 : 1,
              transition: "opacity 500ms ease-in-out",
            }}
            onTransitionEnd={handleFadeEnd}
          >
            {/* Glass blur layer */}
            <div
              className="absolute inset-0 rounded-lg overflow-hidden z-10"
              style={{
                backdropFilter: "blur(20px)",
                WebkitBackdropFilter: "blur(20px)",
                backgroundColor: "rgba(0, 0, 0, 0.15)",
              }}
            />
          </div>
        )}

        {/* Loading message — slides from center to bottom then stays */}
        <div
          className="absolute z-40 left-1/2 pointer-events-none"
          style={{
            top: phase === "loading" ? "50%" : "calc(100% - 4rem)",
            transform:
              phase === "loading"
                ? "translate(-50%, -50%)"
                : "translate(-50%, 0)",
            transition: "top 600ms ease-in-out, transform 600ms ease-in-out",
          }}
        >
          <div className="px-4 py-2 text-sm font-medium text-neutral-950 bg-neutral-300 rounded shadow-sm whitespace-nowrap">
            Loading document…
          </div>
        </div>
      </div>
    </div>
  );
}
