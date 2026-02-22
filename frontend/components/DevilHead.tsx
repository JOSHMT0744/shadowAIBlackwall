"use client";

import React from "react";

const DEVIL_CHARS = ["$", "!", "=", ";", "~", "-", ":", ","];

const DEVIL_SHADES = [
  "rgba(100, 70, 130, 0.75)",
  "rgba(120, 85, 150, 0.65)",
  "rgba(90, 60, 115, 0.85)",
  "rgba(140, 100, 170, 0.55)",
  "rgba(110, 75, 140, 0.70)",
  "rgba(80, 55, 105, 0.80)",
  "rgba(130, 90, 160, 0.60)",
  "rgba(95, 65, 120, 0.72)",
];

const DEVIL_RAW = [
  ".1............................1.",
  "11...........................11.",
  "111.........................111.",
  "1111.......................1111.",
  ".11111...................11111..",
  "..111111...............111111..",
  "...1111111..........1111111...",
  "....11111111111111111111111...",
  ".....1111111111111111111111...",
  "....111111111111111111111111..",
  "...1111111111111111111111111..",
  "..111111111111111111111111111.",
  ".1111111111111111111111111111.",
  ".11111111111111111111111111111",
  "111111111111111111111111111111",
  "111111111111111111111111111111",
  "11111..111111111111..111111111",
  "11111..111111111111..111111111",
  "111111111111111111111111111111",
  ".1111111111111111111111111111.",
  "..11111111111111111111111111..",
  "..1111111111111111111111111...",
  "...1111111111..11..11111111..",
  "...1111111111111111111111111..",
  "....11111111111111111111111...",
  ".....111111111111111111.......",
  "......1111111111111111........",
  "........11111111111...........",
  ".........1111111111............",
];
const DEVIL_MAX_W = Math.max(...DEVIL_RAW.map((r) => r.length));
const DEVIL_GRID_NORM = DEVIL_RAW.map((r) => r.padEnd(DEVIL_MAX_W, "."));
const DEVIL_NUM_ROWS = DEVIL_GRID_NORM.length;

function devilRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const _colRng = devilRng(6661);
const DEVIL_COL_WIDTHS = Array.from({ length: DEVIL_MAX_W }, () =>
  Math.floor(_colRng() * 10) + 10
);
const DEVIL_ROW_H = 14;

type DevilCell =
  | { t: 0 }
  | { t: 1; shade: string }
  | { t: 2; ch: string; op: number };

const JAW_CURVE = Array.from({ length: DEVIL_MAX_W }, (_, c) => {
  const center = DEVIL_MAX_W / 2;
  const norm = (c - center) / center;
  return Math.floor(23 + 3 * (1 - norm * norm));
});

const DEVIL_CELLS: { cell: DevilCell; jaw: boolean }[][] = (() => {
  const rng = devilRng(4207);
  const out: { cell: DevilCell; jaw: boolean }[][] = [];

  for (let r = 0; r < DEVIL_NUM_ROWS; r++) {
    const row: { cell: DevilCell; jaw: boolean }[] = [];
    for (let c = 0; c < DEVIL_MAX_W; c++) {
      const isJaw = r >= JAW_CURVE[c];
      const filled = DEVIL_GRID_NORM[r][c] === "1";

      if (!filled) {
        let adj = false;
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < DEVIL_NUM_ROWS && nc >= 0 && nc < DEVIL_MAX_W && DEVIL_GRID_NORM[nr][nc] === "1") {
            adj = true;
            break;
          }
        }
        if (adj && rng() < 0.08) {
          const t = c / DEVIL_MAX_W;
          if (t < 0.45 + rng() * 0.15) {
            row.push({ cell: { t: 1, shade: DEVIL_SHADES[Math.floor(rng() * DEVIL_SHADES.length)] }, jaw: isJaw });
          } else {
            row.push({ cell: { t: 2, ch: DEVIL_CHARS[Math.floor(rng() * DEVIL_CHARS.length)], op: 0.2 + rng() * 0.15 }, jaw: isJaw });
          }
        } else {
          row.push({ cell: { t: 0 }, jaw: isJaw });
        }
        continue;
      }

      let edge = false;
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nr >= DEVIL_NUM_ROWS || nc < 0 || nc >= DEVIL_MAX_W || DEVIL_GRID_NORM[nr][nc] === ".") {
          edge = true;
          break;
        }
      }
      if (edge && rng() < 0.12) {
        row.push({ cell: { t: 0 }, jaw: isJaw });
      } else {
        const t = c / DEVIL_MAX_W;
        if (t < 0.42 + rng() * 0.18) {
          row.push({ cell: { t: 1, shade: DEVIL_SHADES[Math.floor(rng() * DEVIL_SHADES.length)] }, jaw: isJaw });
        } else {
          row.push({ cell: { t: 2, ch: DEVIL_CHARS[Math.floor(rng() * DEVIL_CHARS.length)], op: 0.3 + rng() * 0.25 }, jaw: isJaw });
        }
      }
    }
    out.push(row);
  }
  return out;
})();

const gridCols = DEVIL_COL_WIDTHS.map((w) => `${w}px`).join(" ");

const DevilHead = ({ dissolving, laughing }: { dissolving: boolean; laughing: boolean }) => (
  <div
    className="select-none pointer-events-none"
    style={{
      display: "grid",
      gridTemplateColumns: gridCols,
      gridTemplateRows: `repeat(${DEVIL_NUM_ROWS}, ${DEVIL_ROW_H}px)`,
    }}
  >
    {DEVIL_CELLS.flatMap((row, r) =>
      row.map(({ cell, jaw }, c) => {
        const k = `${r}-${c}`;

        if (dissolving) {
          const dissolveDelay = r * 35 + Math.abs(c - DEVIL_MAX_W / 2) * 4;
          const jawOpen = jaw ? "devilJawScream 0.6s ease-out forwards" : undefined;
          const dissolveAnim = `devilDissolve 0.4s ease-in ${dissolveDelay}ms forwards`;
          const anim = jawOpen ? `${jawOpen}, ${dissolveAnim}` : dissolveAnim;
          const s: React.CSSProperties = { animation: anim };
          if (cell.t === 0) return <div key={k} style={s} />;
          if (cell.t === 1) return <div key={k} style={{ backgroundColor: cell.shade, ...s }} />;
          return (
            <div key={k} className="font-mono flex items-center justify-center" style={{ color: `rgba(168, 140, 196, ${cell.op})`, fontSize: 10, ...s }}>
              {cell.ch}
            </div>
          );
        }

        const jawAnim = jaw && laughing ? "devilLaugh 1.2s ease-in-out infinite" : undefined;
        if (cell.t === 0) return <div key={k} style={jawAnim ? { animation: jawAnim } : undefined} />;
        if (cell.t === 1) {
          return <div key={k} style={{ backgroundColor: cell.shade, animation: jawAnim }} />;
        }
        return (
          <div
            key={k}
            className="font-mono flex items-center justify-center"
            style={{ color: `rgba(168, 140, 196, ${cell.op})`, fontSize: 10, animation: jawAnim }}
          >
            {cell.ch}
          </div>
        );
      })
    )}
  </div>
);

export default DevilHead;
