"use client";

import React, { useState } from "react";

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

const colToSection = new Map<number, number>();
SECTIONS.forEach((indices, si) => {
  indices.forEach((ci) => colToSection.set(ci, si));
});

const Page = () => {
  const h = 100;
  const half = h / 2;
  const [hovered, setHovered] = useState<number | null>(null);

  let x = 0;
  const rects = COLS.map((col, i) => {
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
  const totalW = x;

  return (
    <div className="flex items-center justify-center h-screen w-full bg-white">
      <svg
        height={260}
        width={260 * (totalW / h)}
        viewBox={`0 0 ${totalW} ${h}`}
        xmlns="http://www.w3.org/2000/svg"
      >
        {rects.map((r) => (
          <rect
            key={r.i}
            x={r.x}
            y={r.y}
            width={r.w}
            height={r.h}
            fill={hovered === r.section ? SECTION_COLORS[r.section] : "black"}
            style={{ transition: "fill 200ms ease" }}
            onMouseEnter={() => setHovered(r.section)}
            onMouseLeave={() => setHovered(null)}
            cursor="pointer"
          />
        ))}
      </svg>
    </div>
  );
};

export default Page;
