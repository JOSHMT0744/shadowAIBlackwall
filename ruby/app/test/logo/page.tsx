"use client";

import React from "react";

const BlackwallLogo = ({ size = 260 }: { size?: number }) => {
  const w = 100;
  const half = w / 2;

  const rows: { h: number; side: "right" | "left" }[] = [
    { h: 12, side: "right" },
    { h: 20, side: "left" },
    { h: 28, side: "right" },
    { h: 40, side: "left" },
  ];

  const totalH = rows.reduce((sum, r) => sum + r.h, 0);
  const vbW = w + 20;
  const vbH = totalH;

  let y = 0;
  const rects = rows.map((row) => {
    const rect = {
      x: row.side === "right" ? half : 0,
      y,
      w: half,
      h: row.h,
    };
    y += row.h;
    return rect;
  });

  return (
    <svg
      width={size}
      height={size * (vbH / vbW)}
      viewBox={`0 0 ${vbW} ${vbH}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill="black" />
      ))}
      <text
        x={w + 2}
        y={10}
        fontSize="12"
        fontFamily="Arial, sans-serif"
        fill="black"
      >
        ®
      </text>
    </svg>
  );
};

const Page = () => {
  return (
    <div className="flex items-center justify-center h-screen w-full bg-white">
      <BlackwallLogo size={260} />
    </div>
  );
};

export default Page;
