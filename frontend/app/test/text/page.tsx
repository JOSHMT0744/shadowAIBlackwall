"use client";

import React, { useState, useEffect, useRef } from "react";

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

// ── Abstraction mapping (disabled for now) ───────────────────────────────────

// ── Scramble engine ──────────────────────────────────────────────────────────

const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const TICK_MS = 40;
const SCRAMBLE_LEAD_TICKS = 15;
const BLACKOUT_EVERY = 2;

function randomChar(): string {
  return CHARS[Math.floor(Math.random() * CHARS.length)];
}

function scrambleArr(len: number, source: string): string[] {
  const arr: string[] = [];
  for (let i = 0; i < len; i++) {
    arr.push(source[i] === " " ? " " : randomChar());
  }
  return arr;
}

function ScrambleSpan({ original }: { original: string }) {
  const [chars, setChars] = useState<string[]>(() => scrambleArr(original.length, original));
  const [mask, setMask] = useState<boolean[]>(() =>
    Array(original.length).fill(false)
  );

  useEffect(() => {
    const len = original.length;
    let tick = 0;
    let blackedCount = 0;
    let done = false;

    setChars(scrambleArr(len, original));
    setMask(Array(len).fill(false));

    const interval = setInterval(() => {
      if (done) return;
      tick++;

      setChars(scrambleArr(len, original));

      if (tick > SCRAMBLE_LEAD_TICKS && tick % BLACKOUT_EVERY === 0 && blackedCount < len) {
        const idx = blackedCount++;
        setMask((prev) => {
          const n = [...prev];
          n[idx] = true;
          return n;
        });
      }

      if (blackedCount >= len) {
        done = true;
        clearInterval(interval);
      }
    }, TICK_MS);

    return () => clearInterval(interval);
  }, [original]);

  return (
    <span className="font-mono select-none inline-flex">
      {chars.map((ch, i) => (
        <span
          key={i}
          style={{
            backgroundColor: mask[i] ? "rgb(23,23,23)" : "transparent",
            color: mask[i] ? "rgb(23,23,23)" : "inherit",
            transition: "background-color 80ms ease, color 80ms ease",
          }}
        >
          {ch === " " ? "\u00A0" : ch}
        </span>
      ))}
    </span>
  );
}

// ── Text parsers ──────────────────────────────────────────────────────────────

function parseBoldSegment(
  text: string,
  keyPrefix: string
): React.ReactNode[] {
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
    )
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
  resetKey: number
): React.ReactNode[] {
  const rawSegments = text.split(/({{.*?}})/g);
  const segments = mergeAdjacentScrambles(rawSegments);

  return segments.flatMap((seg, i) => {
    if (seg.startsWith("{{") && seg.endsWith("}}")) {
      const phrase = seg.slice(2, -2);
      return [
        <ScrambleSpan
          key={`${keyPrefix}-s${i}-${resetKey}`}
          original={phrase}
        />,
      ];
    }
    return parseBoldSegment(seg, `${keyPrefix}-${i}`);
  });
}

// ── Block renderer ────────────────────────────────────────────────────────────

function renderBlock(block: Block, i: number, resetKey: number) {
  switch (block.type) {
    case "title":
      return (
        <h1
          key={i}
          className="text-[2.25rem] leading-tight font-bold text-neutral-900 mb-6"
        >
          {parseText(block.text, `t${i}`, resetKey)}
        </h1>
      );
    case "h2":
      return (
        <h2
          key={i}
          className="text-2xl font-semibold text-neutral-900 mt-10 mb-3"
        >
          {parseText(block.text, `h2${i}`, resetKey)}
        </h2>
      );
    case "h3":
      return (
        <h3
          key={i}
          className="text-lg font-semibold text-neutral-900 mt-7 mb-2"
        >
          {parseText(block.text, `h3${i}`, resetKey)}
        </h3>
      );
    case "p":
      return (
        <p
          key={i}
          className="text-[0.95rem] leading-relaxed text-neutral-700 mb-4"
        >
          {parseText(block.text, `p${i}`, resetKey)}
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
              {parseText(item, `l${i}-${j}`, resetKey)}
            </li>
          ))}
        </ul>
      );
  }
}

// ── Page ──────────────────────────────────────────────────────────────────────

const Page = () => {
  const [resetKey, setResetKey] = useState(0);

  return (
    <div className="w-full h-screen flex flex-col p-12 bg-neutral-200 items-center">
      <div className="mb-4 shrink-0">
        <button
          onClick={() => setResetKey((k) => k + 1)}
          className="px-4 py-2 text-sm font-medium bg-neutral-900 text-neutral-50 rounded hover:bg-neutral-700 transition-colors"
        >
          Reset Document
        </button>
      </div>
      <div className="w-xl flex-1 min-h-0 rounded-lg shadow-2xl overflow-y-auto scrollbar-hide bg-white p-10">
        {CONTENT.map((block, i) => renderBlock(block, i, resetKey))}
      </div>
    </div>
  );
};

export default Page;
