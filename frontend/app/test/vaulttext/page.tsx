"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

// ── Block type system (same as test/text) ────────────────────────────────────

type Block =
  | { type: "title"; text: string }
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "p"; text: string }
  | { type: "list"; items: string[] };

const CONTENT: Block[] = [
  {
    type: "title",
    text: "Cash flow and liquidity forecast",
  },
  { type: "h2", text: "Executive Summary" },
  {
    type: "p",
    text: "Acme Equity closed Q3 2025 with a strong cash position of €18.4M, reflecting stable revenue growth and disciplined expense management.",
  },
  {
    type: "p",
    text: "While revenue has remained consistent with projections, operating expenses increased by 7% QoQ, driven by higher marketing spend related to the launch of new products.",
  },
  {
    type: "p",
    text: "Liquidity remains healthy, with 7.8 months of runway at the current burn rate. However, upcoming capital expenditures and a planned office expansion in Berlin are expected to reduce liquidity to 5.5 months by mid-Q2 2026, unless offset by increased revenue or external financing.",
  },
  { type: "h2", text: "Financial Overview" },
  { type: "h3", text: "Revenue Performance" },
  {
    type: "p",
    text: "Q3 2025 revenue totaled €9.2M, a 4% increase year-over-year and in line with management's forecasts. The primary drivers of growth were continued expansion in the DACH region and successful upselling to existing institutional clients. Recurring revenue accounted for 82% of total revenue, underscoring the stability of the business model.",
  },
  { type: "h3", text: "Expense Breakdown" },
  {
    type: "p",
    text: "Operating expenses for the quarter reached €7.1M, up from €6.6M in Q2 2025. The main contributors to this increase were:",
  },
  {
    type: "list",
    items: [
      "Personnel costs: Up 9% QoQ, reflecting the addition of 12 FTEs in engineering and product management.",
      "Marketing and sales: Increased by 11% due to the launch campaign for the AI-driven portfolio analysis tool.",
      "General and administrative: Remained stable, with minor increases related to legal and compliance costs.",
    ],
  },
  { type: "h2", text: "Liquidity Forecast" },
  {
    type: "p",
    text: "Based on current projections, the company expects to maintain positive cash flow through Q1 2026. The planned Berlin office expansion represents a one-time capital outlay of approximately €2.1M, scheduled for Q2 2026.",
  },
  {
    type: "p",
    text: "Management has identified two primary mitigation strategies: accelerating enterprise client onboarding to increase recurring revenue by 15%, and securing a €5M revolving credit facility currently under negotiation with Deutsche Bank.",
  },
];

// ── Micropic dummy data ──────────────────────────────────────────────────────

const MICROPIC = {
  status: "secured" as const,
  statusLabel: "Secured",
  codeLabel: "INSTA_07_STG01-1",
  category: "Financial",
  refCode: "SGQA_RF_07",
  code: 7,
};

// ── Block renderer (dark theme) ──────────────────────────────────────────────

function renderBlock(
  block: Block,
  i: number,
  refs: React.MutableRefObject<Record<number, HTMLElement | null>>,
) {
  const refCb = (el: HTMLElement | null) => {
    refs.current[i] = el;
  };

  switch (block.type) {
    case "title":
      return (
        <h1
          key={i}
          ref={refCb}
          data-block-idx={i}
          className="text-[2.25rem] leading-tight font-bold text-neutral-50 mb-6"
        >
          {block.text}
        </h1>
      );
    case "h2":
      return (
        <h2
          key={i}
          ref={refCb}
          data-block-idx={i}
          className="text-2xl font-semibold text-neutral-50 mt-10 mb-3"
        >
          {block.text}
        </h2>
      );
    case "h3":
      return (
        <h3
          key={i}
          ref={refCb}
          data-block-idx={i}
          className="text-lg font-semibold text-neutral-200 mt-7 mb-2"
        >
          {block.text}
        </h3>
      );
    case "p":
      return (
        <p
          key={i}
          ref={refCb}
          data-block-idx={i}
          className="text-[0.95rem] leading-relaxed text-neutral-400 mb-4"
        >
          {block.text}
        </p>
      );
    case "list":
      return (
        <ul
          key={i}
          ref={refCb}
          data-block-idx={i}
          className="list-disc pl-6 mb-4 space-y-2"
        >
          {block.items.map((item, j) => (
            <li
              key={j}
              className="text-[0.95rem] leading-relaxed text-neutral-400"
            >
              {item}
            </li>
          ))}
        </ul>
      );
  }
}

// ── Bar width map for mini navbar ────────────────────────────────────────────

const BAR_WIDTH: Record<Block["type"], number> = {
  title: 36,
  h2: 28,
  h3: 20,
  p: 14,
  list: 14,
};

const BAR_DIM = "bg-neutral-600";

function getBarLabel(block: Block): string {
  switch (block.type) {
    case "title":
      return block.text;
    case "h2":
      return block.text;
    case "h3":
      return block.text;
    case "p":
      return block.text.length > 50
        ? block.text.slice(0, 50) + "…"
        : block.text;
    case "list":
      return `List (${block.items.length} items)`;
  }
}

// ── Page ──────────────────────────────────────────────────────────────────────

const LABEL_SIZE: Record<Block["type"], string> = {
  title: "text-[11px] text-neutral-100 font-medium",
  h2: "text-[10px] text-neutral-200",
  h3: "text-[9px] text-neutral-300 pl-2",
  p: "text-[9px] text-neutral-500 pl-4",
  list: "text-[9px] text-neutral-500 pl-4",
};

const Page = () => {
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const blockRefs = useRef<Record<number, HTMLElement | null>>({});
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;

    const updateActive = () => {
      const top = container.scrollTop;
      let closest = 0;
      let closestDist = Infinity;

      for (const [key, el] of Object.entries(blockRefs.current)) {
        if (!el) continue;
        const dist = Math.abs(el.offsetTop - top);
        if (dist < closestDist) {
          closestDist = dist;
          closest = Number(key);
        }
      }
      setActiveIdx(closest);
    };

    updateActive();
    container.addEventListener("scroll", updateActive, { passive: true });
    return () => container.removeEventListener("scroll", updateActive);
  }, []);

  const handleBarClick = useCallback((idx: number) => {
    const el = blockRefs.current[idx];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  return (
    <div className="w-full h-screen bg-neutral-800 flex flex-col text-neutral-50 overflow-hidden">
      {/* ── Top Bar ─────────────────────────────────────────────────── */}
      <div className="w-full px-8 py-3 flex justify-between items-center shrink-0 border-b border-neutral-700/50">
        {/* Breadcrumb */}
        <div className="flex items-center gap-1.5 text-xs font-mono tracking-wider">
          <span className="text-neutral-500">BLACKWALL</span>
          <span className="text-neutral-600">&gt;</span>
          <span className="text-neutral-400">Vault</span>
          <span className="text-neutral-600">:</span>
          <span className="text-lime-400">Nexagen</span>
          <span className="text-neutral-600">&gt;</span>
          <span className="text-neutral-300">Q3_Report.pdf</span>
        </div>

        {/* Delete button (Bridging style) */}
        <button className="flex items-center gap-2 px-4 py-1.5 bg-neutral-900 border border-amber-500/40 text-amber-400 text-xs font-mono tracking-[0.15em] uppercase cursor-pointer hover:border-amber-400 hover:text-amber-300 transition-colors">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          DELETE
        </button>
      </div>

      {/* ── Main content area ───────────────────────────────────────── */}
      <div className="flex-1 min-h-0 flex">
        {/* ── Left sidebar: Micropic ──────────────────────────────── */}
        <div className="w-64 shrink-0 flex flex-col items-center pt-10 px-6">
          {/* Status badge */}
          <div className="flex items-center gap-2 mb-2 self-start">
            <div className="h-1.5 w-1.5 rounded-full bg-neutral-300" />
            <span className="text-[9px] tracking-[0.2em] font-mono uppercase text-neutral-400">
              {MICROPIC.statusLabel}
            </span>
          </div>

          {/* Card */}
          <div className="flex shadow-2xl w-full">
            {/* Left panel */}
            <div
              className="bg-white flex flex-col justify-between p-4 flex-1"
              style={{ height: 90 }}
            >
              <span className="text-[7px] tracking-[0.2em] text-neutral-400 font-mono uppercase">
                {MICROPIC.codeLabel}
              </span>
              <span className="text-lg font-medium text-neutral-900 leading-tight">
                {MICROPIC.category}
              </span>
            </div>
            {/* Right panel */}
            <div
              className="bg-white flex flex-col justify-between p-4 border-l border-neutral-200"
              style={{ width: 90, height: 90 }}
            >
              <span className="text-[7px] tracking-[0.2em] text-neutral-400 font-mono">
                {MICROPIC.refCode}
              </span>
              <span className="text-3xl font-medium text-neutral-900 leading-none">
                {MICROPIC.code}
              </span>
            </div>
          </div>

          {/* Metadata with corner notch brackets */}
          <div className="relative w-full mt-6 p-3">
            {/* Top-left bracket */}
            <span className="absolute top-0 left-0 w-3 h-3 border-t border-l border-neutral-500" />
            {/* Bottom-right bracket */}
            <span className="absolute bottom-0 right-0 w-3 h-3 border-b border-r border-neutral-500" />

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-600">
                  TYPE
                </span>
                <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-400">
                  PDF
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-600">
                  SIZE
                </span>
                <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-400">
                  2.4 MB
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-600">
                  PAGES
                </span>
                <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-400">
                  14
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-600">
                  HASH
                </span>
                <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-400">
                  a3f8…c1d2
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Center: Document content ────────────────────────────── */}
        <div
          ref={scrollRef}
          className="flex-1 min-w-0 overflow-y-auto scrollbar-hide py-10 px-12"
        >
          <div className="max-w-2xl mx-auto">
            {/* eslint-disable-next-line react-compiler/react-compiler, react-hooks/refs */}
            {CONTENT.map((block, i) => renderBlock(block, i, blockRefs))}
          </div>
        </div>

        {/* ── Right sidebar: Mini navbar ──────────────────────────── */}
        <div
          className="relative shrink-0 w-16"
          onMouseEnter={() => setSidebarHovered(true)}
          onMouseLeave={() => setSidebarHovered(false)}
        >
          {/* Bars (always visible, never move) */}
          <div className="flex flex-col items-end pt-10 pr-4 gap-[6px]">
            {CONTENT.map((block, i) => (
              <div
                key={i}
                className={`h-[2px] transition-all duration-150 ${
                  i === activeIdx
                    ? "bg-neutral-50 shadow-[0_0_6px_rgba(255,255,255,0.4)]"
                    : BAR_DIM
                }`}
                style={{ width: BAR_WIDTH[block.type] }}
              />
            ))}
          </div>

          {/* Overlay panel (slides in from right on hover, just names) */}
          <div
            className={`absolute top-0 right-0 h-full bg-neutral-800/95 backdrop-blur-sm pt-10 pr-4 pl-5 flex flex-col gap-1 transition-all duration-100 ease-out overflow-hidden ${
              sidebarHovered
                ? "opacity-100 translate-x-0"
                : "opacity-0 translate-x-full pointer-events-none"
            }`}
          >
            {CONTENT.map((block, i) => {
              const isActive = i === activeIdx;
              return (
                <span
                  key={i}
                  className={`font-mono tracking-wider whitespace-nowrap cursor-pointer ${LABEL_SIZE[block.type]} ${
                    isActive ? "!text-neutral-50" : ""
                  }`}
                  onClick={() => handleBarClick(i)}
                >
                  {getBarLabel(block)}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Page;
