"use client";

import React, { useState, useEffect, useRef } from "react";

const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const ORIGINAL = "Scrambled";
const SCRAMBLE_INTERVAL = 50;

function scrambleText(text: string): string {
  return text
    .split("")
    .map((ch) =>
      ch === " " ? " " : CHARS[Math.floor(Math.random() * CHARS.length)]
    )
    .join("");
}

const Page = () => {
  const [display, setDisplay] = useState(ORIGINAL);
  const [hovered, setHovered] = useState(false);
  const frameRef = useRef<ReturnType<typeof setInterval> | null>(null);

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

  return (
    <div className="w-screen h-screen items-center justify-center text-4xl flex bg-neutral-800 text-neutral-50 font-mono">
      <span
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className="cursor-pointer select-none"
      >
        {display}
      </span>
    </div>
  );
};

export default Page;
