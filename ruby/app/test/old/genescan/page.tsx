"use client";

import React, { useRef, useEffect, useState, useMemo } from "react";

const BASES = ["A", "T", "G", "C"] as const;
const BASE_COLORS: Record<string, string> = {
  A: "#22c55e",
  T: "#ef4444",
  G: "#3b82f6",
  C: "#eab308",
};

const LOGO_PATTERN: { w: number; side: "top" | "bottom" }[] = [
  { w: 12, side: "bottom" },
  { w: 20, side: "top" },
  { w: 28, side: "bottom" },
  { w: 40, side: "top" },
];

function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function generateSequence(count: number, seed: number) {
  const rand = seededRandom(seed);
  return Array.from({ length: count }, () => BASES[Math.floor(rand() * 4)]);
}

function generateLogoSegments(repetitions: number) {
  const segments: { x: number; w: number; side: "top" | "bottom" }[] = [];
  let x = 0;
  for (let rep = 0; rep < repetitions; rep++) {
    for (const block of LOGO_PATTERN) {
      segments.push({ x, w: block.w, side: block.side });
      x += block.w;
    }
  }
  return segments;
}

const REPS = 14;
const SEGMENTS = generateLogoSegments(REPS);
const TOTAL_W = SEGMENTS.reduce((s, seg) => s + seg.w, 0);
const SEQ_COUNT = Math.floor(TOTAL_W / 2.4);
const TOP_SEQ = generateSequence(SEQ_COUNT, 42);
const BOT_SEQ = generateSequence(SEQ_COUNT, 137);

const GeneticStrip = ({
  scrollX,
  containerWidth,
}: {
  scrollX: number;
  containerWidth: number;
}) => {
  const scale = 6;
  const stripH = 200;
  const barH = 28;
  const gap = 60;
  const topY = stripH / 2 - gap / 2 - barH;
  const botY = stripH / 2 + gap / 2;
  const totalPx = TOTAL_W * scale;

  const visibleStart = scrollX - 200;
  const visibleEnd = scrollX + containerWidth + 200;

  return (
    <svg
      width={containerWidth}
      height={stripH}
      viewBox={`${scrollX} 0 ${containerWidth} ${stripH}`}
      className="block"
    >
      <line
        x1={0}
        y1={stripH / 2}
        x2={totalPx}
        y2={stripH / 2}
        stroke="rgba(34,197,94,0.06)"
        strokeWidth="1"
      />

      {SEGMENTS.map((seg, i) => {
        const sx = seg.x * scale;
        const sw = seg.w * scale;
        if (sx + sw < visibleStart || sx > visibleEnd) return null;

        const y = seg.side === "top" ? topY : botY;
        return (
          <rect
            key={`seg-${i}`}
            x={sx}
            y={y}
            width={sw}
            height={barH}
            fill="rgba(245,245,245,0.92)"
            rx={1}
          />
        );
      })}

      {SEGMENTS.map((seg, i) => {
        const sx = seg.x * scale;
        const sw = seg.w * scale;
        const cx = sx + sw / 2;
        if (cx < visibleStart || cx > visibleEnd) return null;

        const y1 = seg.side === "top" ? topY + barH : botY;
        const y2 = seg.side === "top" ? botY : topY + barH;
        return (
          <line
            key={`rung-${i}`}
            x1={cx}
            y1={y1}
            x2={cx}
            y2={y2}
            stroke="rgba(245,245,245,0.08)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        );
      })}
    </svg>
  );
};

const SequenceRail = ({
  sequence,
  scrollX,
  containerWidth,
  scanPos,
}: {
  sequence: string[];
  scrollX: number;
  containerWidth: number;
  scanPos: number;
}) => {
  const charW = 14.4;
  const startIdx = Math.max(0, Math.floor(scrollX / charW) - 2);
  const endIdx = Math.min(
    sequence.length,
    Math.ceil((scrollX + containerWidth) / charW) + 2
  );

  const visible = useMemo(() => {
    const items: { idx: number; base: string; x: number }[] = [];
    for (let i = startIdx; i < endIdx; i++) {
      items.push({ idx: i, base: sequence[i], x: i * charW });
    }
    return items;
  }, [startIdx, endIdx, sequence]);

  return (
    <svg
      width={containerWidth}
      height={20}
      viewBox={`${scrollX} 0 ${containerWidth} 20`}
      className="block"
    >
      {visible.map(({ idx, base, x }) => {
        const dist = Math.abs(x - scanPos);
        const glow = dist < 120 ? 1 - dist / 120 : 0;
        const opacity = 0.25 + glow * 0.75;
        return (
          <text
            key={idx}
            x={x}
            y={15}
            fontSize="11"
            fontFamily="monospace"
            fill={BASE_COLORS[base]}
            opacity={opacity}
          >
            {base}
          </text>
        );
      })}
    </svg>
  );
};

const ScanLine = ({
  scanPos,
  scrollX,
  height,
}: {
  scanPos: number;
  scrollX: number;
  height: number;
}) => {
  const localX = scanPos - scrollX;
  if (localX < -40 || localX > 2000) return null;

  return (
    <div
      className="absolute top-0 pointer-events-none"
      style={{
        left: localX,
        width: 80,
        height,
      }}
    >
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(90deg, transparent 0%, rgba(34,197,94,0.12) 40%, rgba(34,197,94,0.25) 50%, rgba(34,197,94,0.12) 60%, transparent 100%)`,
        }}
      />
      <div
        className="absolute top-0 bottom-0"
        style={{
          left: "50%",
          width: 1,
          background: "rgba(34,197,94,0.6)",
          boxShadow: "0 0 8px rgba(34,197,94,0.4)",
        }}
      />
    </div>
  );
};

const IndexRuler = ({
  scrollX,
  containerWidth,
}: {
  scrollX: number;
  containerWidth: number;
}) => {
  const step = 200;
  const start = Math.floor(scrollX / step) * step;
  const end = scrollX + containerWidth + step;
  const ticks: number[] = [];
  for (let v = start; v <= end; v += step) {
    if (v >= 0) ticks.push(v);
  }

  return (
    <svg
      width={containerWidth}
      height={18}
      viewBox={`${scrollX} 0 ${containerWidth} 18`}
      className="block"
    >
      {ticks.map((v) => (
        <g key={v}>
          <line
            x1={v}
            y1={14}
            x2={v}
            y2={18}
            stroke="rgba(163,163,163,0.3)"
            strokeWidth="1"
          />
          <text
            x={v + 3}
            y={12}
            fontSize="9"
            fontFamily="monospace"
            fill="rgba(163,163,163,0.4)"
          >
            {v}
          </text>
        </g>
      ))}
    </svg>
  );
};

const Page = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerW, setContainerW] = useState(1200);
  const scrollXRef = useRef(0);
  const [scrollX, setScrollX] = useState(0);
  const [scanPos, setScanPos] = useState(0);
  const animRef = useRef<number>(0);
  const scale = 6;
  const totalPx = TOTAL_W * scale;

  useEffect(() => {
    const measure = () => {
      if (containerRef.current) {
        setContainerW(containerRef.current.clientWidth);
      }
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    const speed = 0.35;
    let lastT = performance.now();

    const tick = (now: number) => {
      const dt = now - lastT;
      lastT = now;

      scrollXRef.current += speed * dt;
      if (scrollXRef.current > totalPx - containerW) {
        scrollXRef.current = 0;
      }

      const scanSpeed = 1.8;
      setScanPos((prev) => {
        const next = prev + scanSpeed * dt;
        return next > totalPx ? 0 : next;
      });

      setScrollX(Math.floor(scrollXRef.current));
      animRef.current = requestAnimationFrame(tick);
    };

    animRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animRef.current);
  }, [totalPx, containerW]);

  const readingIdx = Math.floor(scanPos / 14.4);
  const currentBase =
    readingIdx < TOP_SEQ.length ? TOP_SEQ[readingIdx] : "A";

  return (
    <div className="w-screen h-screen bg-neutral-950 flex flex-col overflow-hidden select-none">
      <div className="flex items-center justify-between px-8 pt-6 pb-2">
        <div className="flex items-center gap-4">
          <LogoMark />
          <div>
            <h1 className="text-neutral-200 text-sm font-mono tracking-widest uppercase">
              Blackwall Genomic Sequencer
            </h1>
            <p className="text-neutral-600 text-xs font-mono mt-0.5">
              STRAND ANALYSIS &mdash; REAL-TIME DECODE
            </p>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            <span className="text-green-500 text-xs font-mono">SCANNING</span>
          </div>
          <span className="text-neutral-600 text-xs font-mono">
            POS {Math.floor(scanPos)} / {totalPx}
          </span>
        </div>
      </div>

      <div className="flex-1 flex flex-col px-8 pb-6 gap-2 min-h-0">
        <div className="flex gap-4 text-[10px] font-mono text-neutral-600 px-1">
          {BASES.map((b) => (
            <span key={b} className="flex items-center gap-1">
              <span
                className="inline-block w-2 h-2 rounded-sm"
                style={{ background: BASE_COLORS[b] }}
              />
              {b}
            </span>
          ))}
          <span className="ml-auto">
            BASE PAIR COUNT: {SEQ_COUNT.toLocaleString()}
          </span>
        </div>

        <div
          ref={containerRef}
          className="relative flex-1 border border-neutral-800 rounded bg-neutral-950 overflow-hidden"
        >
          <div className="absolute inset-0 flex flex-col justify-center">
            <div className="px-0">
              <SequenceRail
                sequence={TOP_SEQ}
                scrollX={scrollX}
                containerWidth={containerW}
                scanPos={scanPos}
              />
            </div>

            <div className="my-1">
              <GeneticStrip scrollX={scrollX} containerWidth={containerW} />
            </div>

            <div className="px-0">
              <SequenceRail
                sequence={BOT_SEQ}
                scrollX={scrollX}
                containerWidth={containerW}
                scanPos={scanPos}
              />
            </div>
          </div>

          <ScanLine scanPos={scanPos} scrollX={scrollX} height={400} />

          <div className="absolute bottom-0 left-0 right-0">
            <IndexRuler scrollX={scrollX} containerWidth={containerW} />
          </div>
        </div>

        <div className="flex items-center justify-between text-[10px] font-mono text-neutral-700 px-1">
          <span>
            READING:{" "}
            <span style={{ color: BASE_COLORS[currentBase] }}>
              {currentBase}
            </span>{" "}
            @ idx {readingIdx}
          </span>
          <span>
            STRAND LENGTH: {TOTAL_W} &bull; SEGMENTS:{" "}
            {SEGMENTS.length} &bull; SCALE: {scale}x
          </span>
        </div>
      </div>
    </div>
  );
};

const LogoMark = () => {
  const rows = [
    { w: 12, side: "right" },
    { w: 20, side: "left" },
    { w: 28, side: "right" },
    { w: 40, side: "left" },
  ] as const;

  const totalW = 100;
  const half = totalW / 2;
  const blockH = 8;
  const totalH = rows.length * blockH;

  let x = 0;
  const rects = rows.map((row) => {
    const rect = {
      x,
      y: row.side === "right" ? 0 : blockH,
      w: row.w * (totalW / 100),
      h: blockH,
    };
    x += row.w * (totalW / 100);
    return rect;
  });

  return (
    <svg
      width={80}
      height={20}
      viewBox={`0 0 ${totalW} ${totalH}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      {rects.map((r, i) => (
        <rect
          key={i}
          x={r.x}
          y={r.y}
          width={r.w}
          height={r.h}
          fill="rgb(212,212,212)"
        />
      ))}
    </svg>
  );
};

export default Page;
