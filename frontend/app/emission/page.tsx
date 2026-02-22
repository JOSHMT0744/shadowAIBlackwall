"use client";

import BlackwallLogo from "@/components/BlackwallLogo";
import Link from "next/link";
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";

const MUTATE_COLOR = "rgb(163,230,53)";
const SETTLED_COLOR = "rgb(250,250,250)";
const ANIM_MS = 320;
const FADE_MS = 400;
const COL_STAGGER = 25;
const MUTATE_STAGGER = 50;
const NUM_COLS = 20;

const DAEMON_NAMES = [
  "AZRAEL",
  "MOROS",
  "NERGAL",
  "ABADDON",
  "SAMAEL",
  "BELETH",
  "CAIM",
  "PHENEX",
  "OROBAS",
  "VASSAGO",
];

const SECTION_COLORS = ["#ef4444", "#3b82f6", "#22c55e", "#eab308", "#a855f7"];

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

const SECTIONS: number[][] = [
  [0, 1, 2, 3],
  [4, 5, 6, 7],
  [8, 9, 10, 11],
  [12, 13, 14, 15],
  [16, 17, 18, 19],
];

const colToSection = new Map<number, number>();
SECTIONS.forEach((indices, si) => {
  indices.forEach((ci) => colToSection.set(ci, si));
});

function seededRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function generateCols(seed: number): { w: number; side: "top" | "bottom" }[] {
  const rng = seededRng(seed);
  return Array.from({ length: NUM_COLS }, () => ({
    w: Math.floor(rng() * 37) + 8,
    side: rng() > 0.5 ? ("top" as const) : ("bottom" as const),
  }));
}

const DAEMON_COLS = DAEMON_NAMES.map((_, i) => generateCols((i + 1) * 7919));

type SwitchPhase = "idle" | "out-start" | "out-run" | "in-start" | "in-run";
type MutatePhase = "idle" | "out-start" | "out-run" | "in-start" | "in-run";

const BRACKET_LEN = 8;
const BRACKET_INSET = 4;

const CornerBrackets = ({
  width,
  height,
}: {
  width: number;
  height: number;
}) => {
  const l = BRACKET_LEN;
  const o = BRACKET_INSET;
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

const DaemonItem = ({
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
      className={`relative w-full px-8 py-6 text-center font-mono text-3xl tracking-[0.2em] uppercase transition-colors cursor-pointer ${
        selected ? "text-neutral-50" : "text-neutral-500 hover:text-neutral-300"
      }`}
    >
      {selected && size.w > 0 && (
        <CornerBrackets width={size.w} height={size.h} />
      )}
      {name}
    </button>
  );
};

const Page = () => {
  const svgH = 100;
  const half = svgH / 2;

  const [selected, setSelected] = useState(0);
  const [displayIdx, setDisplayIdx] = useState(0);
  const [switchPhase, setSwitchPhase] = useState<SwitchPhase>("idle");

  const [hovered, setHovered] = useState<number | null>(null);
  const [mutated, setMutated] = useState<Set<number>>(new Set());
  const [fading, setFading] = useState<Set<number>>(new Set());
  const [mutateTarget, setMutateTarget] = useState<number | null>(null);
  const [mutatePhase, setMutatePhase] = useState<MutatePhase>("idle");

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const cols = DAEMON_COLS[displayIdx];
  const rects = useMemo(() => {
    let x = 0;
    return cols.map((col, i) => {
      const rect = {
        i,
        x,
        y: col.side === "bottom" ? half : 0,
        w: col.w,
        h: half,
        section: colToSection.get(i) ?? 0,
      };
      x += col.w;
      return rect;
    });
  }, [cols, half]);

  const totalW =
    rects.length > 0
      ? rects[rects.length - 1].x + rects[rects.length - 1].w
      : 1;

  // --- Switch daemon animation ---
  useEffect(() => {
    if (switchPhase === "out-start") {
      const raf = requestAnimationFrame(() => setSwitchPhase("out-run"));
      return () => cancelAnimationFrame(raf);
    }
    if (switchPhase === "out-run") {
      const maxDelay = (NUM_COLS - 1) * COL_STAGGER;
      const t = setTimeout(
        () => {
          setDisplayIdx(selected);
          setMutated(new Set());
          setFading(new Set());
          setMutateTarget(null);
          setMutatePhase("idle");
          setSwitchPhase("in-start");
        },
        ANIM_MS + maxDelay + 50,
      );
      timers.current.push(t);
    }
    if (switchPhase === "in-start") {
      const raf = requestAnimationFrame(() => setSwitchPhase("in-run"));
      return () => cancelAnimationFrame(raf);
    }
    if (switchPhase === "in-run") {
      const maxDelay = (NUM_COLS - 1) * COL_STAGGER;
      const t = setTimeout(
        () => setSwitchPhase("idle"),
        ANIM_MS + maxDelay + 50,
      );
      timers.current.push(t);
    }
  }, [switchPhase, selected]);

  const handleSelect = useCallback(
    (idx: number) => {
      if (idx === selected && switchPhase === "idle") return;
      if (switchPhase !== "idle") return;
      if (mutatePhase !== "idle") return;
      setSelected(idx);
      setSwitchPhase("out-start");
    },
    [selected, switchPhase, mutatePhase],
  );

  // --- Mutate animation ---
  useEffect(() => {
    if (mutatePhase === "out-start") {
      const raf = requestAnimationFrame(() => setMutatePhase("out-run"));
      return () => cancelAnimationFrame(raf);
    }
    if (mutatePhase === "out-run") {
      const maxDelay = (SECTIONS[mutateTarget!].length - 1) * MUTATE_STAGGER;
      const t = setTimeout(
        () => setMutatePhase("in-start"),
        ANIM_MS + maxDelay + 50,
      );
      timers.current.push(t);
    }
    if (mutatePhase === "in-start") {
      const raf = requestAnimationFrame(() => setMutatePhase("in-run"));
      return () => cancelAnimationFrame(raf);
    }
    if (mutatePhase === "in-run") {
      const maxDelay = (SECTIONS[mutateTarget!].length - 1) * MUTATE_STAGGER;
      const t = setTimeout(
        () => {
          const s = mutateTarget!;
          setMutated((prev) => new Set(prev).add(s));
          setFading((prev) => new Set(prev).add(s));
          setMutateTarget(null);
          setMutatePhase("idle");
          requestAnimationFrame(() => {
            setFading((prev) => {
              const next = new Set(prev);
              next.delete(s);
              return next;
            });
          });
        },
        ANIM_MS + maxDelay + 50,
      );
      timers.current.push(t);
    }
  }, [mutatePhase, mutateTarget]);

  const handleMutate = useCallback(() => {
    if (mutatePhase !== "idle" || switchPhase !== "idle") return;
    const available = SECTIONS.map((_, i) => i).filter((i) => !mutated.has(i));
    if (available.length === 0) return;
    const target = available[Math.floor(Math.random() * available.length)];
    setMutateTarget(target);
    setMutatePhase("out-start");
  }, [mutatePhase, switchPhase, mutated]);

  const localIdx = (colIdx: number, section: number) =>
    SECTIONS[section].indexOf(colIdx);

  const getFill = (section: number) => {
    if (mutated.has(section)) {
      if (fading.has(section)) return MUTATE_COLOR;
      return hovered === section ? SECTION_COLORS[section] : SETTLED_COLOR;
    }
    return hovered === section ? SECTION_COLORS[section] : "white";
  };

  const isBusy = switchPhase !== "idle" || mutatePhase !== "idle";
  const hoveredSection = hovered !== null ? hovered : null;
  const isMutatedSection =
    hoveredSection !== null && mutated.has(hoveredSection);

  return (
    <div className="w-full h-screen bg-neutral-800 flex flex-col text-neutral-50 overflow-hidden">
      {/* Topbar */}
      <div className="w-full px-8 py-3 flex items-center shrink-0 border-b border-neutral-700/50">
        <div className="flex items-center gap-1.5 text-xs font-mono tracking-wider">
          <Link
            href="/vault"
            className="flex items-center gap-1.5 text-neutral-500 hover:text-neutral-300 transition-colors"
          >
            <BlackwallLogo size={16} fill="currentColor" />
            BLACKWALL
          </Link>
          <span className="text-neutral-600">&gt;</span>
          <span className="text-lime-400">Emissions</span>
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-1 min-h-0">
        {/* Left sidebar */}
        <div className="w-72 shrink-0 relative pl-6">
          <div className="absolute inset-0 pl-6 overflow-y-auto scrollbar-hide flex flex-col items-center py-16 gap-2">
            {DAEMON_NAMES.map((name, i) => (
              <DaemonItem
                key={name}
                name={name}
                selected={selected === i}
                onClick={() => handleSelect(i)}
              />
            ))}
          </div>
          <div
            className="absolute top-0 left-0 right-0 h-24 pointer-events-none z-10"
            style={{
              background:
                "linear-gradient(to bottom, rgb(38,38,38), transparent)",
            }}
          />
          <div
            className="absolute bottom-0 left-0 right-0 h-24 pointer-events-none z-10"
            style={{
              background: "linear-gradient(to top, rgb(38,38,38), transparent)",
            }}
          />
        </div>

        {/* Right panel */}
        <div className="flex-1 flex flex-col items-center justify-center gap-8">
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
                    {SECTION_LABELS[hoveredSection]}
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
                  {hoveredSection !== null
                    ? SECTION_PROMPTS[hoveredSection]
                    : "\u00A0"}
                </p>
              </div>
            </div>
          </div>

          <svg
            height={260}
            width={260 * (totalW / svgH)}
            viewBox={`0 0 ${totalW} ${svgH}`}
            xmlns="http://www.w3.org/2000/svg"
          >
            {rects.map((r) => {
              const isMutateTarget = mutateTarget === r.section;
              const staggerSwitch = r.i * COL_STAGGER;
              const staggerMutate = localIdx(r.i, r.section) * MUTATE_STAGGER;

              // --- Switch animation rects ---
              if (switchPhase === "out-start" || switchPhase === "out-run") {
                const go = switchPhase === "out-run";
                return (
                  <rect
                    key={`sw-out-${r.i}`}
                    x={r.x}
                    y={r.y}
                    width={r.w}
                    height={r.h}
                    fill={getFill(r.section)}
                    style={{
                      transform: go ? "translateY(-50px)" : "translateY(0)",
                      opacity: go ? 0 : 1,
                      transition: go
                        ? `transform ${ANIM_MS}ms ease ${staggerSwitch}ms, opacity ${ANIM_MS}ms ease ${staggerSwitch}ms`
                        : "none",
                    }}
                  />
                );
              }

              if (switchPhase === "in-start" || switchPhase === "in-run") {
                const go = switchPhase === "in-run";
                return (
                  <rect
                    key={`sw-in-${r.i}`}
                    x={r.x}
                    y={r.y}
                    width={r.w}
                    height={r.h}
                    fill="white"
                    style={{
                      transform: go ? "translateY(0)" : "translateY(50px)",
                      opacity: go ? 1 : 0,
                      transition: go
                        ? `transform ${ANIM_MS}ms ease ${staggerSwitch}ms, opacity ${ANIM_MS}ms ease ${staggerSwitch}ms`
                        : "none",
                    }}
                  />
                );
              }

              // --- Mutate animation rects ---
              if (
                isMutateTarget &&
                (mutatePhase === "out-start" || mutatePhase === "out-run")
              ) {
                const go = mutatePhase === "out-run";
                return (
                  <rect
                    key={`m-out-${r.i}`}
                    x={r.x}
                    y={r.y}
                    width={r.w}
                    height={r.h}
                    fill="white"
                    style={{
                      transform: go ? "translateY(-50px)" : "translateY(0)",
                      opacity: go ? 0 : 1,
                      transition: go
                        ? `transform ${ANIM_MS}ms ease ${staggerMutate}ms, opacity ${ANIM_MS}ms ease ${staggerMutate}ms`
                        : "none",
                    }}
                  />
                );
              }

              if (
                isMutateTarget &&
                (mutatePhase === "in-start" || mutatePhase === "in-run")
              ) {
                const go = mutatePhase === "in-run";
                return (
                  <rect
                    key={`m-in-${r.i}`}
                    x={r.x}
                    y={r.y}
                    width={r.w}
                    height={r.h}
                    fill={MUTATE_COLOR}
                    style={{
                      transform: go ? "translateY(0)" : "translateY(50px)",
                      opacity: go ? 1 : 0,
                      transition: go
                        ? `transform ${ANIM_MS}ms ease ${staggerMutate}ms, opacity ${ANIM_MS}ms ease ${staggerMutate}ms`
                        : "none",
                    }}
                  />
                );
              }

              // --- Default rects ---
              return (
                <rect
                  key={r.i}
                  x={r.x}
                  y={r.y}
                  width={r.w}
                  height={r.h}
                  fill={getFill(r.section)}
                  style={{
                    transition: `fill ${mutated.has(r.section) ? FADE_MS : 200}ms ease`,
                  }}
                  onMouseEnter={() => setHovered(r.section)}
                  onMouseLeave={() => setHovered(null)}
                  cursor="pointer"
                />
              );
            })}
          </svg>

          <button
            onClick={handleMutate}
            disabled={isBusy || mutated.size >= SECTIONS.length}
            className="px-6 py-3 bg-neutral-900 border border-neutral-600 text-neutral-400 text-sm tracking-[0.15em] font-mono uppercase hover:text-lime-400 hover:border-lime-400 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Mutate
          </button>
        </div>
      </div>
    </div>
  );
};

export default Page;
