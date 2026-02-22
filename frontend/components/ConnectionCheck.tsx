"use client";

import React, { useState } from "react";

interface ConnectionCheckProps {
  open: boolean;
  onCollapse: () => void;
}

export default function ConnectionCheck({ open, onCollapse }: ConnectionCheckProps) {
  const [collapseHover, setCollapseHover] = useState(false);

  return (
    <div
      className="shrink-0 flex flex-col items-center transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] relative mt-3"
      style={{
        height: open ? 150 : 0,
        opacity: open ? 1 : 0,
        transform: open ? "translateY(0)" : "translateY(40px)",
        overflow: "hidden",
        zIndex: open ? 45 : undefined,
      }}
    >
      <div className="w-full flex-1 rounded-lg border border-neutral-600 flex flex-col overflow-hidden" style={{ backgroundColor: "rgb(48, 48, 48)" }}>
        <style>{`
          @keyframes helixScrollH {
            0% { transform: translateX(0); }
            100% { transform: translateX(-25%); }
          }
        `}</style>
        <div className="flex-1 w-full relative overflow-hidden">
          <div
            style={{ animation: "helixScrollH 10s linear infinite" }}
            className="flex flex-row items-center h-full"
          >
            {[...Array(4)].map((_, dup) => {
              const bases = ["T", "C", "G", "A", "G", "A", "T", "C", "G", "T", "A", "C"];
              const comps: Record<string, string> = { T: "A", A: "T", C: "G", G: "C" };
              const steps = 12;
              return bases.map((b, i) => {
                const t = (i % steps) / steps;
                const raw = Math.sin(t * Math.PI);
                const spread = Math.pow(raw, 0.6);
                const gap = Math.round(spread * 12);
                const c = comps[b];
                if (gap === 0) {
                  return (
                    <div key={`${dup}-${i}`} className="flex flex-col items-center justify-center font-unique text-[10px] text-neutral-500 shrink-0" style={{ width: 20 }}>
                      <span>{b}</span>
                      <span>{c}</span>
                    </div>
                  );
                }
                return (
                  <div key={`${dup}-${i}`} className="flex flex-col items-center justify-center font-unique text-[10px] text-neutral-500 shrink-0" style={{ width: 20 }}>
                    <span>{b}</span>
                    {Array.from({ length: gap }).map((_, di) => (
                      <span key={di} className="text-[6px] text-neutral-600 leading-[0.6]">·</span>
                    ))}
                    <span>{c}</span>
                  </div>
                );
              });
            })}
          </div>
          <div className="absolute top-0 bottom-0 left-0 w-10 pointer-events-none z-10" style={{ background: "linear-gradient(to right, rgb(48,48,48) 20%, transparent)" }} />
          <div className="absolute top-0 bottom-0 right-0 w-10 pointer-events-none z-10" style={{ background: "linear-gradient(to left, rgb(48,48,48) 20%, transparent)" }} />
        </div>
        <div className="shrink-0 px-4 py-2 flex items-center gap-2 border-t border-neutral-600">
          <div className="w-1.5 h-1.5 rounded-full bg-lime-400" style={{ animation: "runwayBlink 2s ease-in-out infinite" }} />
          <span className="text-[10px] tracking-[0.15em] font-mono uppercase text-neutral-500">Websocket.Connected</span>
        </div>
      </div>
      <div onClick={onCollapse} onMouseEnter={() => setCollapseHover(true)} onMouseLeave={() => setCollapseHover(false)} className="relative flex items-center justify-center select-none cursor-pointer shrink-0" style={{ width: 200, height: 24, marginTop: -1 }}>
        <div className="absolute inset-0 transition-all duration-300" style={{ clipPath: "polygon(0% 0%, 100% 0%, 92% 100%, 8% 100%)", background: collapseHover ? "rgb(245, 245, 245)" : "rgb(115, 115, 115)" }} />
        <div className="absolute transition-all duration-300" style={{ top: 0, left: 1, right: 1, bottom: 1, clipPath: "polygon(0% 0%, 100% 0%, 92% 100%, 8% 100%)", background: collapseHover ? "rgb(255, 255, 255)" : "rgb(48, 48, 48)" }} />
        <span className="relative z-10 text-[9px] tracking-[0.2em] font-mono uppercase transition-colors duration-300" style={{ color: collapseHover ? "rgb(23, 23, 23)" : "rgb(163, 163, 163)" }}>Collapse</span>
      </div>
    </div>
  );
}
