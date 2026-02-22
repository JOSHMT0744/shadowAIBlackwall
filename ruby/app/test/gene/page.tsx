"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";

const MUTATE_COLOR = "rgb(163,230,53)";
const SETTLED_COLOR = "rgb(250,250,250)";
const ANIM_MS = 350;
const FADE_MS = 400;
const STAGGER_MS = 50;

const COLS: { w: number; side: "top" | "bottom" }[] = [
  { w: 12, side: "bottom" },
  { w: 20, side: "top" },
  { w: 28, side: "bottom" },
  { w: 40, side: "top" },
  { w: 16, side: "bottom" },
  { w: 32, side: "top" },
  { w: 10, side: "bottom" },
  { w: 24, side: "top" },
  { w: 36, side: "bottom" },
  { w: 14, side: "top" },
  { w: 44, side: "bottom" },
  { w: 18, side: "top" },
  { w: 8, side: "bottom" },
  { w: 30, side: "top" },
  { w: 22, side: "bottom" },
  { w: 38, side: "top" },
  { w: 12, side: "bottom" },
  { w: 26, side: "top" },
  { w: 34, side: "bottom" },
  { w: 16, side: "top" },
];

const SECTION_COLORS = [
  "#ef4444",
  "#3b82f6",
  "#22c55e",
  "#eab308",
  "#a855f7",
];

const SECTIONS: number[][] = [
  [0, 1, 2, 3],
  [4, 5, 6, 7],
  [8, 9, 10, 11],
  [12, 13, 14, 15],
  [16, 17, 18, 19],
];

const SECTION_NAMES = ["HELIX_A", "HELIX_B", "HELIX_C", "HELIX_D", "HELIX_E"];
const SECTION_CODES = [14, 27, 33, 8, 41];
const SECTION_LABELS = ["Sequenced", "Encoded", "Spliced", "Bonded", "Paired"];
const SECTION_PROMPTS = [
  "Analyze the upstream regulatory region for transcription factor binding motifs and predict expression under oxidative stress conditions...",
  "Cross-reference the variant call set against ClinVar entries with pathogenic significance and flag novel missense mutations in exon 4...",
  "Generate a codon-optimized sequence for mammalian expression, ensuring GC content between 45-65% while preserving native splice signals...",
  "Simulate protein folding dynamics for the mutant isoform at 310K and compare RMSD trajectories against the wild-type crystal structure...",
  "Map the epigenetic landscape across the CpG island cluster and identify differentially methylated regions between treated and control cohorts...",
];

const colToSection = new Map<number, number>();
SECTIONS.forEach((indices, si) => {
  indices.forEach((ci) => colToSection.set(ci, si));
});

type Phase = "idle" | "out-start" | "out-run" | "in-start" | "in-run";

const Page = () => {
  const h = 100;
  const half = h / 2;
  const [hovered, setHovered] = useState<number | null>(null);
  const [mutated, setMutated] = useState<Set<number>>(new Set());
  const [fading, setFading] = useState<Set<number>>(new Set());
  const [animTarget, setAnimTarget] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  let xAcc = 0;
  const rects = COLS.map((col, i) => {
    const rect = {
      i,
      x: xAcc,
      y: col.side === "bottom" ? half : 0,
      w: col.w,
      h: half,
      section: colToSection.get(i) ?? 0,
    };
    xAcc += col.w;
    return rect;
  });
  const totalW = xAcc;

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    if (phase === "out-start") {
      const raf = requestAnimationFrame(() => setPhase("out-run"));
      return () => cancelAnimationFrame(raf);
    }
    if (phase === "out-run") {
      const maxDelay = (SECTIONS[animTarget!].length - 1) * STAGGER_MS;
      const t = setTimeout(() => setPhase("in-start"), ANIM_MS + maxDelay + 50);
      timers.current.push(t);
    }
    if (phase === "in-start") {
      const raf = requestAnimationFrame(() => setPhase("in-run"));
      return () => cancelAnimationFrame(raf);
    }
    if (phase === "in-run") {
      const maxDelay = (SECTIONS[animTarget!].length - 1) * STAGGER_MS;
      const t = setTimeout(() => {
        const s = animTarget!;
        setMutated((prev) => new Set(prev).add(s));
        setFading((prev) => new Set(prev).add(s));
        setAnimTarget(null);
        setPhase("idle");

        requestAnimationFrame(() => {
          setFading((prev) => {
            const next = new Set(prev);
            next.delete(s);
            return next;
          });
        });
      }, ANIM_MS + maxDelay + 50);
      timers.current.push(t);
    }
  }, [phase, animTarget]);

  const handleMutate = useCallback(() => {
    if (phase !== "idle") return;
    const available = SECTIONS.map((_, i) => i).filter((i) => !mutated.has(i));
    if (available.length === 0) return;
    const target = available[Math.floor(Math.random() * available.length)];
    setAnimTarget(target);
    setPhase("out-start");
  }, [phase, mutated]);

  const localIdx = (colIdx: number, section: number) =>
    SECTIONS[section].indexOf(colIdx);

  const getFill = (section: number) => {
    if (mutated.has(section)) {
      if (fading.has(section)) return MUTATE_COLOR;
      return hovered === section ? SECTION_COLORS[section] : SETTLED_COLOR;
    }
    return hovered === section ? SECTION_COLORS[section] : "white";
  };

  const hoveredSection = hovered !== null ? hovered : null;
  const isMutatedSection = hoveredSection !== null && mutated.has(hoveredSection);

  return (
    <div className="flex flex-col items-center justify-center h-screen w-full bg-neutral-800 gap-8">
      <div
        className="pointer-events-none"
        style={{
          opacity: hoveredSection !== null ? 1 : 0,
          transition: "opacity 200ms ease",
          minHeight: 140,
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
        }}
      >
        <div className="flex items-center gap-2 mb-1.5">
          {hoveredSection !== null && (
            <>
              <div
                className="h-1.5 w-1.5 rounded-full"
                style={{
                  backgroundColor: isMutatedSection
                    ? "rgb(163,230,53)"
                    : SECTION_COLORS[hoveredSection],
                }}
              />
              <span
                className="text-[9px] tracking-[0.2em] font-mono uppercase"
                style={{
                  color: isMutatedSection
                    ? "rgb(163,230,53)"
                    : "rgb(163,163,163)",
                }}
              >
                {hoveredSection !== null ? SECTION_LABELS[hoveredSection] : "\u00A0"}
              </span>
            </>
          )}
        </div>
        <div className="flex shadow-2xl">
          <div
            className="bg-white flex flex-col justify-between p-4"
            style={{ width: 160, height: 110 }}
          >
            <span className="text-[7px] tracking-[0.2em] text-neutral-400 font-mono uppercase">
              {hoveredSection !== null
                ? `INSTA_${String(SECTION_CODES[hoveredSection]).padStart(2, "0")}_STG01-1`
                : "\u00A0"}
            </span>
            <span className="text-lg font-medium text-neutral-900 leading-tight">
              {hoveredSection !== null
                ? SECTION_NAMES[hoveredSection]
                : "\u00A0"}
            </span>
          </div>
          <div
            className="bg-white flex flex-col justify-between p-4 border-l border-neutral-200"
            style={{ width: 360, height: 110 }}
          >
            <span className="text-[7px] tracking-[0.2em] text-neutral-400 font-mono">
              {hoveredSection !== null
                ? `SGQA_RF_${SECTION_CODES[hoveredSection]}`
                : "\u00A0"}
            </span>
            <p className="text-sm leading-relaxed text-neutral-600 line-clamp-3">
              {hoveredSection !== null ? SECTION_PROMPTS[hoveredSection] : "\u00A0"}
            </p>
          </div>
        </div>
      </div>

      <svg
        height={260}
        width={260 * (totalW / h)}
        viewBox={`0 0 ${totalW} ${h}`}
        xmlns="http://www.w3.org/2000/svg"
      >
        {rects.map((r) => {
          const isTarget = animTarget === r.section;
          const li = localIdx(r.i, r.section);
          const stagger = li * STAGGER_MS;

          if (isTarget && (phase === "out-start" || phase === "out-run")) {
            const go = phase === "out-run";
            return (
              <rect
                key={`out-${r.i}`}
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                fill="white"
                style={{
                  transform: go ? "translateY(-50px)" : "translateY(0)",
                  opacity: go ? 0 : 1,
                  transition: go
                    ? `transform ${ANIM_MS}ms ease ${stagger}ms, opacity ${ANIM_MS}ms ease ${stagger}ms`
                    : "none",
                }}
              />
            );
          }

          if (isTarget && (phase === "in-start" || phase === "in-run")) {
            const go = phase === "in-run";
            return (
              <rect
                key={`in-${r.i}`}
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                fill={MUTATE_COLOR}
                style={{
                  transform: go ? "translateY(0)" : "translateY(50px)",
                  opacity: go ? 1 : 0,
                  transition: go
                    ? `transform ${ANIM_MS}ms ease ${stagger}ms, opacity ${ANIM_MS}ms ease ${stagger}ms`
                    : "none",
                }}
              />
            );
          }

          return (
            <rect
              key={r.i}
              x={r.x}
              y={r.y}
              width={r.w}
              height={r.h}
              fill={getFill(r.section)}
              style={{ transition: `fill ${mutated.has(r.section) ? FADE_MS : 200}ms ease` }}
              onMouseEnter={() => setHovered(r.section)}
              onMouseLeave={() => setHovered(null)}
              cursor="pointer"
            />
          );
        })}
      </svg>

      <button
        onClick={handleMutate}
        disabled={phase !== "idle" || mutated.size >= SECTIONS.length}
        className="px-6 py-3 bg-neutral-900 border border-neutral-600 text-neutral-400 text-sm tracking-[0.15em] font-mono uppercase hover:text-lime-400 hover:border-lime-400 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
      >
        Mutate
      </button>
    </div>
  );
};

export default Page;
