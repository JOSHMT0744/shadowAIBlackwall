"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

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
      ch === " " ? " " : CHARS[Math.floor(Math.random() * CHARS.length)]
    )
    .join("");
}

const Page = () => {
  const [fading, setFading] = useState(false);
  const [display, setDisplay] = useState(ORIGINAL);
  const [hovered, setHovered] = useState(false);
  const frameRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (hovered) {
      if (frameRef.current) clearInterval(frameRef.current);
      frameRef.current = null;
      setDisplay(ORIGINAL);
    } else {
      frameRef.current = setInterval(() => {
        setDisplay(scrambleText(ORIGINAL));
      }, SCRAMBLE_INTERVAL);
    }

    return () => {
      if (frameRef.current) clearInterval(frameRef.current);
    };
  }, [hovered]);

  const handleClick = () => {
    setFading(true);
    setTimeout(() => {
      router.push("/menu?intro=1");
    }, 600);
  };

  return (
    <div
      className="relative p-16 flex items-center h-screen w-full bg-neutral-800 cursor-pointer"
      onClick={handleClick}
    >
      <div className="flex items-center gap-4 text-neutral-50">
        <BlackwallLogo height={48} />
        <span
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          className="font-unique text-5xl font-semibold tracking-tighter leading-none select-none"
        >
          {display}
        </span>
      </div>

      <div
        className={`fixed inset-0 bg-white pointer-events-none transition-opacity duration-500 ease-in-out ${
          fading ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
};

export default Page;
