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

const TOTAL = 3200;

const Page = () => {
  const cols = 12;
  const rows = 8;
  const maxDiag = cols - 1 + rows - 1;
  const [visible, setVisible] = useState(false);
  const [activeDiag, setActiveDiag] = useState(-1);
  const [transitionDone, setTransitionDone] = useState(false);
  const [contentVisible, setContentVisible] = useState(false);

  const [progress, setProgress] = useState(0);
  const [topNum, setTopNum] = useState(0);
  const [botNum, setBotNum] = useState(0);
  const progressRef = useRef(0);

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

  useEffect(() => {
    if (!transitionDone) return;
    let interval: ReturnType<typeof setInterval> | undefined;
    let resetTimeout: ReturnType<typeof setTimeout> | undefined;

    const startCycle = () => {
      interval = setInterval(() => {
        setProgress((prev) => {
          if (prev >= TOTAL) {
            if (interval) clearInterval(interval);
            interval = undefined;
            resetTimeout = setTimeout(() => {
              setProgress(0);
              progressRef.current = 0;
              startCycle();
            }, 2000);
            return TOTAL;
          }
          const increment = Math.floor(Math.random() * 18) + 3;
          const next = Math.min(prev + increment, TOTAL);
          progressRef.current = next;
          return next;
        });
      }, 50);
    };

    startCycle();

    return () => {
      if (interval) clearInterval(interval);
      if (resetTimeout) clearTimeout(resetTimeout);
    };
  }, [transitionDone]);

  useEffect(() => {
    const ratio = progress / TOTAL;
    setTopNum(Math.floor(ratio * 47));
    setBotNum(Math.floor(ratio * 12));
  }, [progress]);

  return (
    <div className="w-screen h-screen bg-white relative overflow-hidden">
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
        <>
          <style>{`
            @keyframes blink {
              0%, 100% { opacity: 1; }
              50% { opacity: 0.2; }
            }
          `}</style>
          <div
            className={[
              "absolute inset-0 z-20 w-full h-full",
              "transition-all duration-500 ease-out",
              contentVisible
                ? "opacity-100 translate-y-0"
                : "opacity-0 translate-y-2",
            ].join(" ")}
          >
            <div className="bg-neutral-800 w-full h-full p-16 space-y-6">
              <div className="h-1/2 w-full flex space-x-4">
                <div className="w-1/3 cursor-pointer h-full bg-neutral-900 border border-neutral-600 flex flex-col p-2">
                  <div className="flex-1 w-full flex flex-col justify-center items-center">
                    <h2 className="text-5xl font-unique text-lime-400">Fake Name</h2>
                  </div>
                  <div className="flex flex-col gap-1">
                    <p className="text-xs text-neutral-300 tracking-wider">
                      Data Objects
                    </p>
                    <div className="h-18 w-full flex space-x-2">
                      <div className="w-full h-full bg-neutral-200">
                        <div className="h-full w-full bg-neutral-50 justify-center p-2 flex flex-col">
                          <h3 className="text-5xl text-neutral-900">122</h3>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="w-1/3 cursor-pointer h-full bg-neutral-320 flex flex-col p-2">
                  <div className="bg-neutral-50 text-sm py-2 px-4 w-fit flex space-x-2 items-center">
                    <div
                      className="w-2 h-2 bg-neutral-950 rounded-full"
                      style={{ animation: "blink 2s ease-in-out infinite" }}
                    />
                    <span>ACTIVE SIMULATION</span>
                  </div>
                  <div className="flex-1 w-full flex justify-center items-center text-center">
                    <h2 className="text-7xl font-unique">SIM</h2>
                  </div>
                  <div className="h-18 w-full flex space-x-2">
                    <div className="w-7/8 h-full bg-neutral-200">
                      <div
                        className="h-full bg-neutral-50 p-2 flex flex-col transition-[width] duration-100 ease-linear"
                        style={{ width: `${(progress / TOTAL) * 100}%` }}
                      >
                        <h3 className="text-3xl">{Math.floor((progress / TOTAL) * 100)}%</h3>
                        <p className="text-xs">{progress}/{TOTAL}</p>
                      </div>
                    </div>
                    <div className="flex-1 h-full flex flex-col">
                      <div className="w-full h-2/3 text-sm items-center p-1 bg-neutral-50 flex flex-col">
                        <span>{topNum}</span>
                        <span className="border-neutral-300 w-1/2 border"></span>
                        <span>{botNum}</span>
                      </div>
                      <div className="w-full h-1/3 bg-neutral-950 text-neutral-50 text-center tracking-tight">
                        ONI
                      </div>
                    </div>
                  </div>
                </div>
                <div className="w-1/3 h-full relative overflow-hidden opacity-50">
                  <div className="absolute inset-0 w-full h-full z-10 flex items-end p-4 px-8">
                    <div className="w-full py-4 bg-neutral-800 border border-neutral-600 text-neutral-500 text-2xl flex items-center justify-center">
                      Offline
                    </div>
                  </div>
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        "linear-gradient(to bottom left, transparent calc(50% - 0.75px), rgb(82,82,82) calc(50% - 0.75px), rgb(82,82,82) calc(50% + 0.75px), transparent calc(50% + 0.75px))",
                    }}
                  />
                  <div className="absolute top-0 left-0 w-3 h-3 bg-neutral-600" />
                  <div className="absolute bottom-0 right-0 w-3 h-3 bg-neutral-600" />
                </div>
              </div>
              <div className="h-1/2 w-full flex space-x-4">
                <div className="w-1/3 h-full relative overflow-hidden opacity-50">
                  <div className="absolute inset-0 w-full h-full z-10 flex items-end p-4 px-8">
                    <div className="w-full py-4 bg-neutral-800 border border-neutral-600 text-neutral-500 text-2xl flex items-center justify-center">
                      Offline
                    </div>
                  </div>
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        "linear-gradient(to bottom left, transparent calc(50% - 0.75px), rgb(82,82,82) calc(50% - 0.75px), rgb(82,82,82) calc(50% + 0.75px), transparent calc(50% + 0.75px))",
                    }}
                  />
                  <div className="absolute top-0 left-0 w-3 h-3 bg-neutral-600" />
                  <div className="absolute bottom-0 right-0 w-3 h-3 bg-neutral-600" />
                </div>
                <div className="w-1/3 h-full relative overflow-hidden opacity-50">
                  <div className="absolute inset-0 w-full h-full z-10 flex items-end p-4 px-8">
                    <div className="w-full py-4 bg-neutral-800 border border-neutral-600 text-neutral-500 text-2xl flex items-center justify-center">
                      Offline
                    </div>
                  </div>
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        "linear-gradient(to bottom left, transparent calc(50% - 0.75px), rgb(82,82,82) calc(50% - 0.75px), rgb(82,82,82) calc(50% + 0.75px), transparent calc(50% + 0.75px))",
                    }}
                  />
                  <div className="absolute top-0 left-0 w-3 h-3 bg-neutral-600" />
                  <div className="absolute bottom-0 right-0 w-3 h-3 bg-neutral-600" />
                </div>
                <div className="w-1/3 h-full relative overflow-hidden opacity-50">
                  <div className="absolute inset-0 w-full h-full z-10 flex items-end p-4 px-8">
                    <div className="w-full py-4 bg-neutral-800 border border-neutral-600 text-neutral-500 text-2xl flex items-center justify-center">
                      Offline
                    </div>
                  </div>
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        "linear-gradient(to bottom left, transparent calc(50% - 0.75px), rgb(82,82,82) calc(50% - 0.75px), rgb(82,82,82) calc(50% + 0.75px), transparent calc(50% + 0.75px))",
                    }}
                  />
                  <div className="absolute top-0 left-0 w-3 h-3 bg-neutral-600" />
                  <div className="absolute bottom-0 right-0 w-3 h-3 bg-neutral-600" />
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default Page;
