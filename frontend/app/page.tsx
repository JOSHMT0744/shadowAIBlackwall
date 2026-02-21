"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const ORIGINAL = "Blackwall";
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
      router.push("/menu");
    }, 600);
  };

  return (
    <div
      className="relative p-16 flex items-center h-screen w-full bg-neutral-800 cursor-pointer"
      onClick={handleClick}
    >
      <span
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className="font-unique text-neutral-50 text-5xl font-semibold tracking-tighter leading-none select-none"
      >
        {display}
      </span>

      <div
        className={`fixed inset-0 bg-white pointer-events-none transition-opacity duration-500 ease-in-out ${
          fading ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
};

export default Page;
