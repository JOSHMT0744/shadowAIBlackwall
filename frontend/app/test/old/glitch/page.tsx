"use client";

import React from "react";
import { useGlitch } from "react-powerglitch";

const Page = () => {
  const glitch = useGlitch({
    playMode: "always",
    createContainers: true,
    hideOverflow: true,
    timing: {
      duration: 4000,
      iterations: Infinity,
    },
    glitchTimeSpan: {
      start: 0.4,
      end: 0.55,
    },
    shake: {
      velocity: 15,
      amplitudeX: 0.04,
      amplitudeY: 0.04,
    },
    slice: {
      count: 6,
      velocity: 12,
      minHeight: 0.02,
      maxHeight: 0.15,
      hueRotate: false,
    },
    pulse: false,
  });

  return (
    <div className="w-screen h-screen bg-neutral-800 flex items-center justify-center select-none">
      <div
        ref={glitch.ref}
        className="bg-red-600 px-20 py-10 flex items-center justify-center"
      >
        <span className="text-neutral-800 font-mono text-6xl font-bold tracking-[0.15em] uppercase">
          BLACKWALL
        </span>
      </div>
    </div>
  );
};

export default Page;
