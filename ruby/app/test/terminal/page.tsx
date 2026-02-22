"use client";

import { AnimatePresence, motion } from "framer-motion";
import React, { useCallback, useEffect, useState } from "react";

const TOTAL_SEGMENTS = 20;
const TOTAL_MB = 62.05;
const FILL_INTERVAL_MS = 140;

const SlideThinking = () => (
  <div className="flex space-x-2 items-center">
    <div className="flex space-x-1 items-center">
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="bg-neutral-50 rounded-full aspect-square h-1.5"
          animate={{ y: [0, -1, 0], scale: [1, 1.08, 1], opacity: [0.35, 0.7, 0.35] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut", delay: i * 0.22 }}
        />
      ))}
    </div>
    <span className="text-neutral-400 text-xs">Scrambling</span>
  </div>
);

const SlideServicePull = ({ filled, onDone }: { filled: number; onDone: () => void }) => {
  useEffect(() => {
    if (filled >= TOTAL_SEGMENTS) onDone();
  }, [filled, onDone]);

  const currentMB = Math.min((filled / TOTAL_SEGMENTS) * TOTAL_MB, TOTAL_MB).toFixed(2);
  const bar = Array.from({ length: TOTAL_SEGMENTS }, (_, i) =>
    i < filled ? "⣿" : "⣀"
  ).join("");

  return (
    <div className="flex items-center space-x-2 text-[11px] font-mono">
      <motion.div
        className="bg-neutral-50 rounded-full h-1.5 w-1.5 shrink-0"
        animate={{ opacity: [0.35, 0.7, 0.35] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
      />
      <span className="text-neutral-300 shrink-0">Biopsy.md</span>
      <span className="text-neutral-500 tracking-tight shrink-0">[{bar}]</span>
      <span className="text-neutral-400 shrink-0">
        {currentMB}MB / {TOTAL_MB}MB Uploading
      </span>
    </div>
  );
};

const Page = () => {
  const [slideIndex, setSlideIndex] = useState(0);
  const [filled, setFilled] = useState(0);

  useEffect(() => {
    if (slideIndex === 0) {
      const t = setTimeout(() => {
        setFilled(0);
        setSlideIndex(1);
      }, 3000);
      return () => clearTimeout(t);
    }
    if (slideIndex === 1) {
      const id = setInterval(() => {
        setFilled((prev) => {
          if (prev >= TOTAL_SEGMENTS) {
            clearInterval(id);
            return prev;
          }
          return prev + 1;
        });
      }, FILL_INTERVAL_MS);
      return () => clearInterval(id);
    }
  }, [slideIndex]);

  const handlePullDone = useCallback(() => {
    const t = setTimeout(() => setSlideIndex(0), 600);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="w-full min-h-screen flex items-center justify-center bg-neutral-800">
      <div className="w-lg border border-neutral-600 rounded-lg p-2 bg-neutral-700 overflow-hidden h-10 relative">
        <AnimatePresence mode="wait">
          {slideIndex === 0 ? (
            <motion.div
              key="thinking"
              className="absolute inset-0 flex items-center px-3"
              initial={{ y: 8, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -8, opacity: 0 }}
              transition={{ duration: 0.25, ease: "easeInOut" }}
            >
              <SlideThinking />
            </motion.div>
          ) : (
            <motion.div
              key="service"
              className="absolute inset-0 flex items-center px-3"
              initial={{ y: 8, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -8, opacity: 0 }}
              transition={{ duration: 0.25, ease: "easeInOut" }}
            >
              <SlideServicePull filled={filled} onDone={handlePullDone} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default Page;
