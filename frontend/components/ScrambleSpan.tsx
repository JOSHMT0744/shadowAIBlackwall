"use client";

import React, { useState, useEffect } from "react";

const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const TICK_MS = 40;
const SCRAMBLE_LEAD_TICKS = 15;
const BLACKOUT_EVERY = 2;
const BLACKED_WAIT_TICKS = Math.ceil(2000 / TICK_MS);
const REVEAL_EVERY = 2;
const ADJUST_EVERY = 3;

export function randomChar(): string {
  return CHARS[Math.floor(Math.random() * CHARS.length)];
}

type Slot = {
  char: string;
  blacked: boolean;
  revealed: boolean;
  maxWidth: "1ch" | "0";
};

export interface ScrambleSpanProps {
  original: string;
  abstraction: string;
  active: boolean;
  exposed?: boolean;
  settled?: boolean;
}

export default function ScrambleSpan({
  original,
  abstraction,
  active,
  exposed,
  settled,
}: ScrambleSpanProps) {
  const [glitching, setGlitching] = useState(false);

  useEffect(() => {
    if (!exposed) return;
    let timeout: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const delay = 200 + Math.random() * 600;
      timeout = setTimeout(() => {
        setGlitching(true);
        setTimeout(() => setGlitching(false), 100);
        schedule();
      }, delay);
    };
    schedule();
    return () => clearTimeout(timeout);
  }, [exposed]);

  const [slots, setSlots] = useState<Slot[]>(() =>
    original.split("").map((ch) => ({
      char: ch,
      blacked: false,
      revealed: false,
      maxWidth: "1ch" as const,
    }))
  );

  useEffect(() => {
    if (!active) {
      setSlots(
        original.split("").map((ch) => ({
          char: ch,
          blacked: false,
          revealed: false,
          maxWidth: "1ch" as const,
        }))
      );
      return;
    }

    const oLen = original.length;
    const aLen = abstraction.length;
    const minLen = Math.min(oLen, aLen);

    let phase: "scramble" | "blacked" | "reveal" | "adjust" | "done" =
      "scramble";
    let tick = 0;
    let blackedCount = 0;
    let revealedCount = 0;
    let adjustedCount = 0;

    setSlots(
      original.split("").map((ch) => ({
        char: ch === " " ? " " : randomChar(),
        blacked: false,
        revealed: false,
        maxWidth: "1ch" as const,
      }))
    );

    const interval = setInterval(() => {
      tick++;

      if (phase === "scramble") {
        setSlots((prev) =>
          prev.map((s, i) => ({
            ...s,
            char: original[i] === " " ? " " : randomChar(),
          }))
        );

        if (
          tick > SCRAMBLE_LEAD_TICKS &&
          tick % BLACKOUT_EVERY === 0 &&
          blackedCount < oLen
        ) {
          const idx = blackedCount++;
          setSlots((prev) => {
            const n = [...prev];
            n[idx] = { ...n[idx], blacked: true };
            return n;
          });
        }

        if (blackedCount >= oLen) {
          phase = "blacked";
          tick = 0;

          setSlots((prev) => {
            const n: Slot[] = [];
            for (let i = 0; i < oLen; i++) {
              n.push({
                char: i < aLen ? abstraction[i] : prev[i].char,
                blacked: true,
                revealed: false,
                maxWidth: "1ch",
              });
            }
            return n;
          });
        }
        return;
      }

      if (phase === "blacked") {
        if (tick >= BLACKED_WAIT_TICKS) {
          phase = "reveal";
          tick = 0;
          revealedCount = 0;
        }
        return;
      }

      if (phase === "reveal") {
        if (tick % REVEAL_EVERY === 0 && revealedCount < minLen) {
          const idx = revealedCount++;
          setSlots((prev) => {
            const n = [...prev];
            n[idx] = { ...n[idx], blacked: false, revealed: true };
            return n;
          });
        }

        if (revealedCount >= minLen) {
          if (oLen === aLen) {
            phase = "done";
            clearInterval(interval);
          } else {
            phase = "adjust";
            tick = 0;
            adjustedCount = 0;
          }
        }
        return;
      }

      if (phase === "adjust") {
        if (aLen < oLen) {
          if (tick % ADJUST_EVERY === 0 && adjustedCount < oLen - aLen) {
            const idx = aLen + adjustedCount++;
            setSlots((prev) => {
              const n = [...prev];
              n[idx] = { ...n[idx], maxWidth: "0" };
              return n;
            });
          }
          if (adjustedCount >= oLen - aLen) {
            phase = "done";
            clearInterval(interval);
          }
        } else {
          if (tick % ADJUST_EVERY === 0 && adjustedCount < aLen - oLen) {
            const charIdx = oLen + adjustedCount++;
            setSlots((prev) => [
              ...prev,
              {
                char: abstraction[charIdx],
                blacked: false,
                revealed: true,
                maxWidth: "1ch",
              },
            ]);
          }
          if (adjustedCount >= aLen - oLen) {
            phase = "done";
            clearInterval(interval);
          }
        }
        return;
      }
    }, TICK_MS);

    return () => clearInterval(interval);
  }, [original, abstraction, active]);

  return (
    <span className="font-mono select-none inline-flex">
      {slots.map((s, i) => (
        <span
          key={i}
          style={{
            display: "inline-block",
            maxWidth: s.maxWidth,
            overflow: "hidden",
            whiteSpace: "nowrap",
            backgroundColor: s.blacked ? "rgb(229,229,229)" : "transparent",
            color: s.blacked
              ? "rgb(229,229,229)"
              : settled
                ? "rgb(255, 255, 255)"
                : s.revealed
                  ? "rgb(163, 230, 53)"
                  : "inherit",
            transition:
              "max-width 250ms ease, background-color 80ms ease, color 80ms ease",
          }}
        >
          {glitching && s.char !== " "
            ? randomChar()
            : s.char === " "
              ? "\u00A0"
              : s.char}
        </span>
      ))}
    </span>
  );
}
