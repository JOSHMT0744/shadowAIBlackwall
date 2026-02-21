"use client";

import React, { useRef, useEffect, useState } from "react";

const NotchedCell = ({
  row,
  col,
  rows,
  cols,
  whiteOpacity,
}: {
  row: number;
  col: number;
  rows: number;
  cols: number;
  whiteOpacity: number;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const inset = 6;
  const len = 6;
  const color = "rgb(212, 212, 212)";

  useEffect(() => {
    const update = () => {
      if (ref.current) {
        const { width, height } = ref.current.getBoundingClientRect();
        setSize({ w: Math.round(width), h: Math.round(height) });
      }
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return (
    <div
      ref={ref}
      className="relative"
      style={{
        borderRight:
          col < cols - 1
            ? `1px solid ${whiteOpacity >= 1 ? "transparent" : color}`
            : "none",
        borderBottom:
          row < rows - 1
            ? `1px solid ${whiteOpacity >= 1 ? "transparent" : color}`
            : "none",
        transition: "border-color 400ms ease-in-out",
      }}
    >
      <div
        className="absolute z-10"
        style={{
          top: 0,
          left: 0,
          right: col < cols - 1 ? "-1px" : 0,
          bottom: row < rows - 1 ? "-1px" : 0,
          backgroundColor: "rgb(38, 38, 38)",
          opacity: whiteOpacity,
          transition: "opacity 400ms ease-in-out",
        }}
      />

      {size.w > 0 && size.h > 0 && (
        <svg
          className="absolute inset-0"
          width={size.w}
          height={size.h}
          viewBox={`0 0 ${size.w} ${size.h}`}
          shapeRendering="crispEdges"
          style={{
            opacity: 1 - whiteOpacity,
            transition: "opacity 400ms ease-in-out",
          }}
        >
          <line
            x1={inset}
            y1={inset}
            x2={inset + len}
            y2={inset}
            stroke={color}
            strokeWidth="1"
          />
          <line
            x1={inset}
            y1={inset}
            x2={inset}
            y2={inset + len}
            stroke={color}
            strokeWidth="1"
          />

          <line
            x1={size.w - inset - len}
            y1={size.h - inset}
            x2={size.w - inset}
            y2={size.h - inset}
            stroke={color}
            strokeWidth="1"
          />
          <line
            x1={size.w - inset}
            y1={size.h - inset - len}
            x2={size.w - inset}
            y2={size.h - inset}
            stroke={color}
            strokeWidth="1"
          />
        </svg>
      )}
    </div>
  );
};

const Page = () => {
  const cols = 12;
  const rows = 8;
  const maxDiag = cols - 1 + rows - 1;
  const [visible, setVisible] = useState(false);
  const [activeDiag, setActiveDiag] = useState(-1);
  const [transitionDone, setTransitionDone] = useState(false);
  const [contentVisible, setContentVisible] = useState(false);

  useEffect(() => {
    setVisible(false);
    setActiveDiag(-1);
    setTransitionDone(false);
    setContentVisible(false);

    const raf = requestAnimationFrame(() => setVisible(true));

    let interval: ReturnType<typeof setInterval> | undefined;
    const startTimeout = setTimeout(() => {
      let diag = 0;
      interval = setInterval(() => {
        setActiveDiag(diag);
        diag++;
        if (diag > maxDiag) {
          if (interval) clearInterval(interval);
          interval = undefined;
        }
      }, 80);
    }, 300);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(startTimeout);
      if (interval) clearInterval(interval);
    };
  }, [maxDiag]);

  useEffect(() => {
    if (activeDiag !== maxDiag) return;
    const t = setTimeout(() => setTransitionDone(true), 400);
    return () => clearTimeout(t);
  }, [activeDiag, maxDiag]);

  useEffect(() => {
    if (!transitionDone) return;
    const raf = requestAnimationFrame(() => setContentVisible(true));
    return () => cancelAnimationFrame(raf);
  }, [transitionDone]);

  return (
    <div className="w-screen h-screen bg-white relative">
      <div
        className={`absolute inset-0 grid transition-opacity duration-200 ease-in ${
          visible ? "opacity-100" : "opacity-0"
        }`}
        style={{
          gridTemplateColumns: `repeat(${cols}, 1fr)`,
          gridTemplateRows: `repeat(${rows}, 1fr)`,
        }}
      >
        {Array.from({ length: cols * rows }).map((_, i) => {
          const row = Math.floor(i / cols);
          const col = i % cols;
          const diag = row + col;
          const whiteOpacity = activeDiag >= diag ? 1 : 0;
          return (
            <NotchedCell
              key={i}
              row={row}
              col={col}
              rows={rows}
              cols={cols}
              whiteOpacity={whiteOpacity}
            />
          );
        })}
      </div>

      {transitionDone && (
        <div
          className={[
            "absolute inset-0 z-20 w-full h-full bg-neutral-800",
            "transition-opacity duration-300 ease-out",
            contentVisible ? "opacity-100" : "opacity-0",
          ].join(" ")}
        />
      )}
    </div>
  );
};

export default Page;
