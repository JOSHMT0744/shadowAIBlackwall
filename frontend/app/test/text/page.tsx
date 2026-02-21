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

// ── Scramble logic ────────────────────────────────────────────────────────────

const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const SCRAMBLE_INTERVAL = 50;

function scrambleText(text: string): string {
  return text
    .split("")
    .map((ch) =>
      ch === " " ? " " : CHARS[Math.floor(Math.random() * CHARS.length)]
    )
    .join("");
}

function ScrambleSpan({ word }: { word: string }) {
  const [display, setDisplay] = useState(() => scrambleText(word));
  const [hovered, setHovered] = useState(false);
  const frameRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (hovered) {
      if (frameRef.current) clearInterval(frameRef.current);
      frameRef.current = null;
      setDisplay(word);
    } else {
      frameRef.current = setInterval(() => {
        setDisplay(scrambleText(word));
      }, SCRAMBLE_INTERVAL);
    }
    return () => {
      if (frameRef.current) clearInterval(frameRef.current);
    };
  }, [hovered, word]);

  return (
    <span
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="cursor-pointer select-none font-mono"
    >
      {display}
    </span>
  );
}

// ── Text parsers ──────────────────────────────────────────────────────────────

function parseBoldSegment(text: string, keyPrefix: string): React.ReactNode[] {
  return text.split(/(\*\*.*?\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={`${keyPrefix}-b${i}`} className="font-semibold text-neutral-900">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    )
  );
}

function parseText(text: string, keyPrefix: string): React.ReactNode[] {
  const segments = text.split(/({{.*?}})/g);
  return segments.flatMap((seg, i) => {
    if (seg.startsWith("{{") && seg.endsWith("}}")) {
      const words = seg.slice(2, -2).split(" ");
      return words.flatMap((word, j) => {
        const nodes: React.ReactNode[] = [
          <ScrambleSpan key={`${keyPrefix}-s${i}-${j}`} word={word} />,
        ];
        if (j < words.length - 1) nodes.push(" ");
        return nodes;
      });
    }
    return parseBoldSegment(seg, `${keyPrefix}-${i}`);
  });
}

// ── Block renderer ────────────────────────────────────────────────────────────

function renderBlock(block: Block, i: number) {
  switch (block.type) {
    case "title":
      return (
        <h1 key={i} className="text-[2.25rem] leading-tight font-bold text-neutral-900 mb-6">
          {parseText(block.text, `t${i}`)}
        </h1>
      );
    case "h2":
      return (
        <h2 key={i} className="text-2xl font-semibold text-neutral-900 mt-10 mb-3">
          {parseText(block.text, `h2${i}`)}
        </h2>
      );
    case "h3":
      return (
        <h3 key={i} className="text-lg font-semibold text-neutral-900 mt-7 mb-2">
          {parseText(block.text, `h3${i}`)}
        </h3>
      );
    case "p":
      return (
        <p key={i} className="text-[0.95rem] leading-relaxed text-neutral-700 mb-4">
          {parseText(block.text, `p${i}`)}
        </p>
      );
    case "list":
      return (
        <ul key={i} className="list-disc pl-6 mb-4 space-y-2">
          {block.items.map((item, j) => (
            <li key={j} className="text-[0.95rem] leading-relaxed text-neutral-700">
              {parseText(item, `l${i}-${j}`)}
            </li>
          ))}
        </ul>
      );
  }
}

// ── Page ──────────────────────────────────────────────────────────────────────

const Page = () => {
  return (
    <div className="w-full h-screen flex p-12 bg-neutral-200 justify-center items-center">
      <div className="w-xl h-full rounded-lg shadow-2xl overflow-y-auto scrollbar-hide bg-white p-10">
        {CONTENT.map(renderBlock)}
      </div>
    </div>
  );
};

export default Page;
