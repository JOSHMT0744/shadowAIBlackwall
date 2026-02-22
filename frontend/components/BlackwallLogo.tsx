import React from "react";

const rows: { h: number; side: "right" | "left" }[] = [
  { h: 12, side: "right" },
  { h: 20, side: "left" },
  { h: 28, side: "right" },
  { h: 40, side: "left" },
];

const w = 100;
const half = w / 2;
const totalH = rows.reduce((sum, r) => sum + r.h, 0);

let y = 0;
const rects = rows.map((row) => {
  const rect = { x: row.side === "right" ? half : 0, y, w: half, h: row.h };
  y += row.h;
  return rect;
});

const BlackwallLogo = ({
  size = 260,
  fill = "currentColor",
}: {
  size?: number;
  fill?: string;
}) => (
  <svg
    width={size}
    height={size * (totalH / (w + 20))}
    viewBox={`0 0 ${w + 20} ${totalH}`}
    xmlns="http://www.w3.org/2000/svg"
  >
    {rects.map((r, i) => (
      <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={fill} />
    ))}
  </svg>
);

export default BlackwallLogo;
