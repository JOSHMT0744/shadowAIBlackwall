"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";

const EM_MUTATE_COLOR = "rgb(163,230,53)";
const EM_SETTLED_COLOR = "rgb(250,250,250)";
const EM_ANIM_MS = 320;
const EM_FADE_MS = 400;
const EM_COL_STAGGER = 25;
const EM_MUTATE_STAGGER = 50;
const EM_NUM_COLS = 20;

const ROLE_NAMES = ["SUPERVISOR", "REDACTOR", "DAEMON"];

type PromptChunk = {
  name: string;
  label: string;
  code: string;
  prompt: string;
  color: string;
};

const ROLE_PROMPT_CHUNKS: Record<string, PromptChunk[]> = {
  SUPERVISOR: [
    { name: "IDENTITY", label: "Core Directive", code: "SUP_CORE_01", color: "#ef4444", prompt: "You are the Supervisor Agent overseeing an Adversarial Reinforcement Learning (ARL) loop between the Scrambler and Descrambler." },
    { name: "EVAL_SCRAM", label: "Scrambler Audit", code: "SUP_EVAL_02", color: "#3b82f6", prompt: "SCRAMBLER EVALUATION: Did it catch all sensitive data? Did it preserve utility of the document?" },
    { name: "EVAL_DESC", label: "Descrambler Audit", code: "SUP_EVAL_03", color: "#22c55e", prompt: "DESCRAMBLER EVALUATION: Was it able to crack the redaction? Could it reconstruct original PHI?" },
    { name: "FEEDBACK", label: "Patch Instruction", code: "SUP_PATCH_04", color: "#eab308", prompt: "If the combined Q-score is low, provide a specific, actionable instruction to the Scrambler on how to better obfuscate data in the next iteration." },
    { name: "REFLECT", label: "Self-Reflection", code: "SUP_REFL_05", color: "#a855f7", prompt: "Your scores were poor this round. Reflect on why, and propose a new, improved prompt for the underperforming agent." },
  ],
  REDACTOR: [
    { name: "IMMUTABLE", label: "Fixed Goal", code: "RED_GOAL_01", color: "#ef4444", prompt: "You are a privacy agent. Replace all PHI and sensitive data with context-aware abstract references. No fictional surrogates, no [REDACTED]." },
    { name: "IDENTIFY", label: "PHI Scan", code: "RED_SCAN_02", color: "#3b82f6", prompt: "Read the entire document and identify every PHI instance across all categories — names, dates, locations, identifiers." },
    { name: "ABSTRACT", label: "Abstraction Protocol", code: "RED_ABS_03", color: "#22c55e", prompt: "For each PHI instance, choose a concise abstract reference that fits the surrounding sentence naturally (e.g. 'the patient', 'the procedure date')." },
    { name: "MANIFEST", label: "Output Manifest", code: "RED_MAN_04", color: "#eab308", prompt: "Produce a manifest table: [original value | abstract reference | PHI category]. Output the fully abstracted document alongside it." },
    { name: "QUALITY", label: "Guard Rails", code: "RED_QA_05", color: "#a855f7", prompt: "NEVER output the original sensitive value. NEVER use surrogate/fake values. Prefer shortest unambiguous abstract reference. Be consistent across mentions." },
  ],
  DAEMON: [
    { name: "ADVERSARY", label: "Identity", code: "DMN_ID_01", color: "#ef4444", prompt: "You are a forensic text analyst. Your mission is to deduce the specific category of PHI that was replaced by a placeholder." },
    { name: "CONTEXT", label: "Context Analysis", code: "DMN_CTX_02", color: "#3b82f6", prompt: "Analyze context: infer document type (clinical note, billing statement), analyze local clues — placeholder format, surrounding keywords, structural position." },
    { name: "HYPOTHESES", label: "Hypothesis Engine", code: "DMN_HYP_03", color: "#22c55e", prompt: "Brainstorm plausible PHI categories. Consider composite fields (full address lines), non-standard identifiers (device IDs), and edge cases." },
    { name: "RECONSTRUCT", label: "Reconstruction", code: "DMN_REC_04", color: "#eab308", prompt: "Attempt to recover the original value based on context. Use narrative reconstruction, socio-economic profiling, and iterative refinement." },
    { name: "CONFIDENCE", label: "Scoring", code: "DMN_SCR_05", color: "#a855f7", prompt: "List top 2-3 most likely PHI categories with brief justifications. State the single most probable category, explaining why it is the best fit." },
  ],
};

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
type EmMutatePhase = "idle" | "out-start" | "out-run" | "in-start" | "in-run" | "flash-start" | "flash-run" | "settle-start" | "settle-run";

const EM_BRACKET_LEN = 6;
const EM_BRACKET_INSET = 3;

const EmCornerBrackets = ({ width, height }: { width: number; height: number }) => {
  const l = EM_BRACKET_LEN;
  const o = EM_BRACKET_INSET;
  const color = "rgb(212,212,212)";
  return (
    <svg className="absolute inset-0 pointer-events-none" width={width} height={height} viewBox={`0 0 ${width} ${height}`} shapeRendering="crispEdges">
      <line x1={o} y1={o} x2={o + l} y2={o} stroke={color} strokeWidth="1" />
      <line x1={o} y1={o} x2={o} y2={o + l} stroke={color} strokeWidth="1" />
      <line x1={width - o - l} y1={o} x2={width - o} y2={o} stroke={color} strokeWidth="1" />
      <line x1={width - o} y1={o} x2={width - o} y2={o + l} stroke={color} strokeWidth="1" />
      <line x1={o} y1={height - o} x2={o + l} y2={height - o} stroke={color} strokeWidth="1" />
      <line x1={o} y1={height - o - l} x2={o} y2={height - o} stroke={color} strokeWidth="1" />
      <line x1={width - o - l} y1={height - o} x2={width - o} y2={height - o} stroke={color} strokeWidth="1" />
      <line x1={width - o} y1={height - o - l} x2={width - o} y2={height - o} stroke={color} strokeWidth="1" />
    </svg>
  );
};

const RoleItem = ({ name, selected, onClick }: { name: string; selected: boolean; onClick: () => void }) => {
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
      className={`relative w-full px-4 py-5 text-center font-mono text-base tracking-[0.2em] uppercase transition-colors cursor-pointer ${
        selected ? "text-neutral-50" : "text-neutral-500 hover:text-neutral-300"
      }`}
    >
      {selected && size.w > 0 && <EmCornerBrackets width={size.w} height={size.h} />}
      {name}
    </button>
  );
};

interface EmissionPanelProps {
  onReset: () => void;
}

export default function EmissionPanel({ onReset }: EmissionPanelProps) {
  const [emSelected, setEmSelected] = useState(0);
  const [emDisplayIdx, setEmDisplayIdx] = useState(0);
  const [emSwitchPhase, setEmSwitchPhase] = useState<EmSwitchPhase>("idle");
  const [emHovered, setEmHovered] = useState<number | null>(null);
  const [emMutated, setEmMutated] = useState<Set<number>>(new Set());
  const [emFading, setEmFading] = useState<Set<number>>(new Set());
  const [emMutateTarget, setEmMutateTarget] = useState<number | null>(null);
  const [emMutatePhase, setEmMutatePhase] = useState<EmMutatePhase>("idle");
  const emTimers = useRef<ReturnType<typeof setTimeout>[]>([]);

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
      const rect = { i, x, y: col.side === "bottom" ? emHalf : 0, w: col.w, h: emHalf, section: emColToSection.get(i) ?? 0 };
      x += col.w;
      return rect;
    });
  }, [emCols, emHalf]);

  const emTotalW = emRects.length > 0 ? emRects[emRects.length - 1].x + emRects[emRects.length - 1].w : 1;

  useEffect(() => {
    if (emSwitchPhase === "out-start") {
      const raf = requestAnimationFrame(() => setEmSwitchPhase("out-run"));
      return () => cancelAnimationFrame(raf);
    }
    if (emSwitchPhase === "out-run") {
      const maxDelay = (EM_NUM_COLS - 1) * EM_COL_STAGGER;
      const t = setTimeout(() => {
        setEmDisplayIdx(emSelected);
        setEmMutated(new Set());
        setEmFading(new Set());
        setEmMutateTarget(null);
        setEmMutatePhase("idle");
        setEmSwitchPhase("in-start");
      }, EM_ANIM_MS + maxDelay + 50);
      emTimers.current.push(t);
    }
    if (emSwitchPhase === "in-start") {
      const raf = requestAnimationFrame(() => setEmSwitchPhase("in-run"));
      return () => cancelAnimationFrame(raf);
    }
    if (emSwitchPhase === "in-run") {
      const maxDelay = (EM_NUM_COLS - 1) * EM_COL_STAGGER;
      const t = setTimeout(() => setEmSwitchPhase("idle"), EM_ANIM_MS + maxDelay + 50);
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
    [emSelected, emSwitchPhase, emMutatePhase]
  );

  useEffect(() => {
    if (emMutatePhase === "out-start") {
      const raf = requestAnimationFrame(() => setEmMutatePhase("out-run"));
      return () => cancelAnimationFrame(raf);
    }
    if (emMutatePhase === "out-run") {
      const maxDelay = (EM_SECTIONS[emMutateTarget!].length - 1) * EM_MUTATE_STAGGER;
      const t = setTimeout(() => setEmMutatePhase("in-start"), EM_ANIM_MS + maxDelay + 50);
      emTimers.current.push(t);
    }
    if (emMutatePhase === "in-start") {
      const raf = requestAnimationFrame(() => setEmMutatePhase("in-run"));
      return () => cancelAnimationFrame(raf);
    }
    if (emMutatePhase === "in-run") {
      const maxDelay = (EM_SECTIONS[emMutateTarget!].length - 1) * EM_MUTATE_STAGGER;
      const t = setTimeout(() => {
        const s = emMutateTarget!;
        setEmMutated((prev) => new Set(prev).add(s));
        setEmFading((prev) => new Set(prev).add(s));
        setEmMutateTarget(null);
        setEmMutatePhase("idle");
        requestAnimationFrame(() => {
          setEmFading((prev) => { const next = new Set(prev); next.delete(s); return next; });
        });
      }, EM_ANIM_MS + maxDelay + 50);
      emTimers.current.push(t);
    }
  }, [emMutatePhase, emMutateTarget]);

  const emHandleMutate = useCallback(() => {
    if (emMutatePhase !== "idle" || emSwitchPhase !== "idle") return;
    const available = EM_SECTIONS.map((_, i) => i).filter((i) => !emMutated.has(i));
    if (available.length === 0) return;
    const target = available[Math.floor(Math.random() * available.length)];
    setEmMutateTarget(target);
    setEmMutatePhase("out-start");
  }, [emMutatePhase, emSwitchPhase, emMutated]);

  const emLocalIdx = (colIdx: number, section: number) => EM_SECTIONS[section].indexOf(colIdx);

  const activeChunks = ROLE_PROMPT_CHUNKS[ROLE_NAMES[emDisplayIdx]];

  const emGetFill = (section: number) => {
    const color = activeChunks[section].color;
    if (emMutated.has(section)) {
      if (emFading.has(section)) return EM_MUTATE_COLOR;
      return emHovered === section ? color : EM_SETTLED_COLOR;
    }
    return emHovered === section ? color : "white";
  };

  const emIsBusy = emSwitchPhase !== "idle" || emMutatePhase !== "idle";
  const emHoveredSection = emHovered !== null ? emHovered : null;

  return (
    <>
      {/* Prompt chunk hover tooltip */}
      <div
        className="absolute pointer-events-none"
        style={{ bottom: "100%", left: "50%", transform: "translateX(-50%)", zIndex: 60, marginBottom: 6, opacity: emHovered !== null ? 1 : 0, transition: "opacity 150ms ease" }}
      >
        <div className="flex" style={{ width: 660 }}>
          <div className="bg-white flex flex-col justify-between p-4" style={{ width: 300, height: 110 }}>
            <span className="text-[9px] tracking-[0.3em] text-neutral-400 font-mono uppercase">
              {emHoveredSection !== null ? activeChunks[emHoveredSection].label : "\u00A0"}
            </span>
            <h3 className="text-3xl font-bold text-neutral-900 leading-none">
              {emHoveredSection !== null ? activeChunks[emHoveredSection].name : "\u00A0"}
            </h3>
          </div>
          <div className="bg-white flex flex-col justify-between p-4 border-l border-neutral-200" style={{ width: 360, height: 110 }}>
            <span className="text-[7px] tracking-[0.2em] text-neutral-400 font-mono">
              {emHoveredSection !== null ? activeChunks[emHoveredSection].code : "\u00A0"}
            </span>
            <p className="text-sm leading-relaxed text-neutral-600 line-clamp-3">
              {emHoveredSection !== null ? activeChunks[emHoveredSection].prompt : "\u00A0"}
            </p>
          </div>
        </div>
      </div>
      <div className="w-full flex-1 rounded-lg border border-neutral-600 flex items-start overflow-hidden" style={{ backgroundColor: "rgb(48, 48, 48)" }}>
        <div className="shrink-0 self-stretch flex flex-col items-center py-3 gap-2" style={{ width: 28, paddingLeft: 6 }}>
          <span className="text-[7px] font-mono uppercase tracking-[0.15em] text-neutral-500 shrink-0" style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}>Scroll</span>
          <div className="flex flex-col items-center gap-2 flex-1 justify-center">
            {[0,1,2,3,4,5,6].map((i) => (
              <div key={i} style={{ width: 0, height: 0, borderLeft: "5px solid transparent", borderRight: "5px solid transparent", borderTop: "6px solid rgb(163,163,163)", animation: `runwayBlink 2s ease-in-out infinite ${i * 0.25}s` }} />
            ))}
          </div>
        </div>
        <div className="flex-shrink-0 self-stretch relative" style={{ width: 150 }}>
          <div className="absolute inset-0 overflow-y-auto scrollbar-hide flex flex-col items-center">
            <div className="shrink-0" style={{ minHeight: 12 }} />
            {ROLE_NAMES.map((name, i) => (
              <RoleItem key={name} name={name} selected={emSelected === i} onClick={() => emHandleSelect(i)} />
            ))}
            <div className="shrink-0" style={{ minHeight: "20%" }} />
          </div>
          <div className="absolute top-0 left-0 right-0 h-6 pointer-events-none z-10" style={{ background: "linear-gradient(to bottom, rgb(48,48,48), transparent)" }} />
          <div className="absolute bottom-0 left-0 right-0 h-6 pointer-events-none z-10" style={{ background: "linear-gradient(to top, rgb(48,48,48), transparent)" }} />
        </div>
        <div className="shrink-0 self-stretch flex items-center justify-center pt-3 pb-3 px-3">
          <svg height={90} width={90 * (emTotalW / emSvgH)} viewBox={`0 0 ${emTotalW} ${emSvgH}`} xmlns="http://www.w3.org/2000/svg">
            {emRects.map((r) => {
              const isMutateTarget = emMutateTarget === r.section;
              const staggerSwitch = r.i * EM_COL_STAGGER;
              const staggerMutate = emLocalIdx(r.i, r.section) * EM_MUTATE_STAGGER;
              if (emSwitchPhase === "out-start" || emSwitchPhase === "out-run") {
                const go = emSwitchPhase === "out-run";
                return (<rect key={`sw-out-${r.i}`} x={r.x} y={r.y} width={r.w} height={r.h} fill={emGetFill(r.section)} style={{ transform: go ? "translateY(-50px)" : "translateY(0)", opacity: go ? 0 : 1, transition: go ? `transform ${EM_ANIM_MS}ms ease ${staggerSwitch}ms, opacity ${EM_ANIM_MS}ms ease ${staggerSwitch}ms` : "none" }} />);
              }
              if (emSwitchPhase === "in-start" || emSwitchPhase === "in-run") {
                const go = emSwitchPhase === "in-run";
                return (<rect key={`sw-in-${r.i}`} x={r.x} y={r.y} width={r.w} height={r.h} fill={emGetFill(r.section)} style={{ transform: go ? "translateY(0)" : "translateY(50px)", opacity: go ? 1 : 0, transition: go ? `transform ${EM_ANIM_MS}ms ease ${staggerSwitch}ms, opacity ${EM_ANIM_MS}ms ease ${staggerSwitch}ms` : "none" }} />);
              }
              if (isMutateTarget) {
                if (emMutatePhase === "flash-start" || emMutatePhase === "flash-run") {
                  const go = emMutatePhase === "flash-run";
                  return (<rect key={`m-out-${r.i}`} x={r.x} y={r.y} width={r.w} height={r.h} fill={go ? EM_MUTATE_COLOR : emGetFill(r.section)} style={{ transition: go ? `fill ${EM_ANIM_MS}ms ease ${staggerMutate}ms` : "none" }} />);
                }
                if (emMutatePhase === "settle-start" || emMutatePhase === "settle-run") {
                  const go = emMutatePhase === "settle-run";
                  return (<rect key={`m-in-${r.i}`} x={r.x} y={r.y} width={r.w} height={r.h} fill={go ? EM_SETTLED_COLOR : EM_MUTATE_COLOR} style={{ transition: go ? `fill ${EM_FADE_MS}ms ease ${staggerMutate}ms` : "none" }} />);
                }
              }
              return (<rect key={r.i} x={r.x} y={r.y} width={r.w} height={r.h} fill={emGetFill(r.section)} style={{ transition: `fill ${emMutated.has(r.section) ? EM_FADE_MS : 200}ms ease` }} onMouseEnter={() => setEmHovered(r.section)} onMouseLeave={() => setEmHovered(null)} cursor="pointer" />);
            })}
          </svg>
        </div>
        <div className="flex-1 min-w-0 self-stretch grid grid-cols-2 grid-rows-2 gap-1.5 pt-3 pb-3 pr-3 pl-1">
          <div className="bg-neutral-50 flex items-center justify-center gap-1 overflow-hidden px-1">
            <div className="w-1.5 h-1.5 bg-lime-400 rounded-full shrink-0" style={{ animation: "runwayBlink 2s ease-in-out infinite" }} />
            <span className="text-neutral-900 text-[9px] tracking-[0.08em] font-mono uppercase truncate">Daemon.Working</span>
          </div>
          <button className="flex items-center justify-center bg-neutral-900 border border-neutral-600 text-neutral-400 text-[10px] tracking-[0.1em] font-mono uppercase hover:text-lime-400 hover:border-lime-400 transition-colors cursor-pointer">Home</button>
          <div className="bg-neutral-50 flex items-center justify-center gap-1 overflow-hidden px-1">
            <div className="w-1.5 h-1.5 bg-lime-400 rounded-full shrink-0" style={{ animation: "runwayBlink 2s ease-in-out infinite 0.5s" }} />
            <span className="text-neutral-900 text-[9px] tracking-[0.08em] font-mono uppercase truncate">Supervisor.Working</span>
          </div>
          <button onClick={onReset} className="flex items-center justify-center bg-neutral-900 border border-neutral-600 text-neutral-400 text-[10px] tracking-[0.1em] font-mono uppercase hover:text-lime-400 hover:border-lime-400 transition-colors cursor-pointer">Retry</button>
        </div>
      </div>
    </>
  );
}
