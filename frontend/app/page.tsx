"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const ORIGINAL = "Blackwall";
const SCRAMBLE_INTERVAL = 50;

const BlackwallLogo = ({ height = 48 }: { height?: number }) => {
  const rows = [
    { h: 12, side: "right" },
    { h: 20, side: "left" },
    { h: 28, side: "right" },
    { h: 40, side: "left" },
  ] as const;

  const totalH = 100;
  const w = 100;
  const half = w / 2;
  const aspect = w / totalH;

  let y = 0;
  const rects = rows.map((row) => {
    const rect = { x: row.side === "right" ? half : 0, y, w: half, h: row.h };
    y += row.h;
    return rect;
  });

  return (
    <svg
      height={height}
      width={height * aspect}
      viewBox={`0 0 ${w} ${totalH}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      {rects.map((r, i) => (
        <rect
          key={i}
          x={r.x}
          y={r.y}
          width={r.w}
          height={r.h}
          fill="currentColor"
        />
      ))}
    </svg>
  );
};

function scrambleText(text: string): string {
  return text
    .split("")
    .map((ch) =>
      ch === " " ? " " : CHARS[Math.floor(Math.random() * CHARS.length)],
    )
    .join("");
}

const Page = () => {
  const [fading, setFading] = useState(false);
  const [display, setDisplay] = useState(ORIGINAL);
  const [hovered, setHovered] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [revealedTiles, setRevealedTiles] = useState<Set<number>>(new Set());
  const gridRows = 10;
  const gridCols = 10;
  const totalTiles = gridRows * gridCols;

  const frameRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (hovered && !wiping) {
      if (frameRef.current) clearInterval(frameRef.current);
      frameRef.current = null;
      setDisplay(ORIGINAL);
    } else if (!wiping) {
      if (frameRef.current) clearInterval(frameRef.current);
      frameRef.current = setInterval(() => {
        setDisplay(scrambleText(ORIGINAL));
      }, SCRAMBLE_INTERVAL);
    }

    return () => {
      if (frameRef.current) clearInterval(frameRef.current);
    };
  }, [hovered, wiping]);

  const handleClick = () => {
    if (wiping) return;
    setWiping(true);
    setFading(true);
    if (frameRef.current) {
      clearInterval(frameRef.current);
      frameRef.current = null;
    }
    setDisplay(ORIGINAL);

    const tiles = Array.from({ length: totalTiles }, (_, i) => i);
    // Shuffle tiles
    for (let i = tiles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
    }

    // Reveal them in batches quickly
    let revealed = new Set<number>();
    const batchSize = Math.ceil(totalTiles / 15);
    let currentIdx = 0;

    const interval = setInterval(() => {
      for (
        let i = 0;
        i < batchSize && currentIdx < totalTiles;
        i++, currentIdx++
      ) {
        revealed.add(tiles[currentIdx]);
      }
      setRevealedTiles(new Set(revealed));

      if (currentIdx >= totalTiles) {
        clearInterval(interval);
        setTimeout(() => {
          // Go directly to the synthetic training vault
          router.push("/vault/synthetic");
        }, 300);
      }
    }, 30);
  };

  return (
    <div
      className="relative flex items-center h-screen w-full bg-neutral-800 cursor-pointer overflow-hidden p-16"
      onClick={handleClick}
    >
      <div className="flex items-center gap-4 text-neutral-50 z-10">
        <BlackwallLogo height={48} />
        <span
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          className="font-unique text-5xl font-semibold tracking-tighter leading-none select-none"
        >
          {display}
        </span>
      </div>

      {fading && (
        <div
          className="absolute inset-0 z-50 pointer-events-none"
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${gridCols}, 1fr)`,
            gridTemplateRows: `repeat(${gridRows}, 1fr)`,
          }}
        >
          {Array.from({ length: totalTiles }).map((_, i) => (
            <div
              key={i}
              className={`bg-white transition-opacity duration-100 ease-in ${
                revealedTiles.has(i) ? "opacity-100" : "opacity-0"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default Page;
