"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Upload } from "lucide-react";
import { useParams } from "next/navigation";

type Status = "secured" | "unsecured" | "compromised" | "new";

interface DocItem {
  name: string;
  category: string;
  code: number;
  status: Status;
}

const STATUS_LABEL: Record<Status, string> = {
  secured: "Secured",
  unsecured: "Unsecured",
  compromised: "Unscrambled",
  new: "New Upload",
};

const STATUS_COLOR: Record<Status, { base: string; hover: string }> = {
  secured:     { base: "rgb(245,245,245)", hover: "rgb(255,255,255)" },
  unsecured:   { base: "rgb(115,115,115)", hover: "rgb(245,245,245)" },
  compromised: { base: "rgb(220,60,60)",   hover: "rgb(255,100,100)" },
  new:         { base: "rgb(163,230,53)",  hover: "rgb(190,242,100)" },
};

const RADIUS = 210;
const HOVER_PUSH = 20;
const CARD_OFFSET = 80;
const STAGGER_MS = 50;
const FADE_MS = 250;
const TYPE_CHAR_MS = 20;

const VaultPage = () => {
  const { id } = useParams<{ id: string }>();

  const [items, setItems] = useState<DocItem[]>([]);
  const [initialCount, setInitialCount] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [revealedCount, setRevealedCount] = useState(0);
  const [freshIndices, setFreshIndices] = useState<Set<number>>(new Set());
  const [fadingOut, setFadingOut] = useState<Set<number>>(new Set());
  const [typeProgress, setTypeProgress] = useState<Record<number, number>>({});
  const prevSnap = useRef<Record<number, { angleDeg: number; isLeft: boolean }>>({});
  const frozenPos = useRef<Record<number, { angleDeg: number; isLeft: boolean }>>({});

  useEffect(() => {
    fetch(`/api/vaults/${id}`)
      .then((r) => r.json())
      .then((vault) => {
        setItems(vault.items ?? []);
        setInitialCount(vault.items?.length ?? 0);
        setPendingCount(vault.pendingUploads?.length ?? 0);
        setLoading(false);
      });
  }, [id]);

  const positions = useMemo(
    () =>
      items.map((_, i) => {
        const angle = (i / items.length) * Math.PI * 2 - Math.PI / 2;
        return { angle, cos: Math.cos(angle), sin: Math.sin(angle) };
      }),
    [items]
  );

  useEffect(() => {
    const flips: number[] = [];

    positions.forEach(({ cos, angle }, i) => {
      const shouldBeLeft = cos < -0.01;
      const prev = prevSnap.current[i];
      if (prev !== undefined && prev.isLeft !== shouldBeLeft) {
        flips.push(i);
      }
    });

    if (flips.length > 0) {
      flips.forEach((i) => {
        frozenPos.current[i] = prevSnap.current[i];
      });
      setFadingOut(new Set(flips));

      setTimeout(() => {
        setFadingOut(new Set());
        delete frozenPos.current[flips[0]];

        const starts: Record<number, number> = {};
        flips.forEach((i) => {
          starts[i] = 0;
          delete frozenPos.current[i];
        });
        setTypeProgress((prev) => ({ ...prev, ...starts }));

        flips.forEach((i) => {
          const len = items[i].name.length;
          let ch = 0;
          const tid = setInterval(() => {
            ch++;
            setTypeProgress((prev) => ({ ...prev, [i]: ch }));
            if (ch >= len) {
              clearInterval(tid);
              setTypeProgress((prev) => {
                const next = { ...prev };
                delete next[i];
                return next;
              });
            }
          }, TYPE_CHAR_MS);
        });
      }, FADE_MS);
    }

    const snap: Record<number, { angleDeg: number; isLeft: boolean }> = {};
    positions.forEach(({ cos, angle }, i) => {
      snap[i] = { angleDeg: (angle * 180) / Math.PI, isLeft: cos < -0.01 };
    });
    prevSnap.current = snap;
  }, [positions, items]);

  const revealOrder = useMemo(
    () => items.slice(0, initialCount).map((_, i) => (i === 0 ? 0 : initialCount - i)),
    [initialCount, items]
  );

  useEffect(() => {
    if (loading || initialCount === 0) return;
    let count = 0;
    const tid = setInterval(() => {
      count++;
      setRevealedCount(count);
      if (count >= initialCount) clearInterval(tid);
    }, STAGGER_MS);
    return () => clearInterval(tid);
  }, [loading, initialCount]);

  const handleUpload = useCallback(() => {
    fetch(`/api/vaults/${id}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.item) {
          setItems((prev) => {
            const idx = prev.length;
            setTimeout(() => {
              setFreshIndices((s) => new Set(s).add(idx));
              setRevealedCount((c) => c + 1);
            }, 450);
            return [...prev, data.item as DocItem];
          });
          setPendingCount(data.remainingUploads);
        }
      });
  }, [id]);

  const hovered =
    hoveredIndex !== null && hoveredIndex < items.length
      ? { item: items[hoveredIndex], pos: positions[hoveredIndex] }
      : null;

  if (loading) {
    return (
      <div className="w-screen h-screen bg-neutral-800 flex items-center justify-center">
        <span className="text-neutral-500 text-xs tracking-[0.2em] font-mono">LOADING...</span>
      </div>
    );
  }

  return (
    <div className="w-screen h-screen bg-neutral-800 relative overflow-hidden select-none">
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-1.5">
        <button
          onClick={handleUpload}
          className="text-neutral-500 hover:text-neutral-50 transition-colors duration-150 cursor-pointer"
        >
          <Upload className="h-5 w-5" />
        </button>
        <span className="text-[10px] tracking-[0.2em] text-neutral-500 font-mono">
          secure.link
        </span>
      </div>

      <div
        className="absolute left-1/2 top-1/2"
        style={{ width: 0, height: 0 }}
      >
        {items.map((item, i) => {
          const { angle, cos } = positions[i];
          const isFading = fadingOut.has(i);
          const isTyping = typeProgress[i] !== undefined;
          const frozen = frozenPos.current[i];

          const angleDeg = isFading && frozen
            ? frozen.angleDeg
            : (angle * 180) / Math.PI;
          const isLeft = isFading && frozen
            ? frozen.isLeft
            : cos < -0.01;

          const isActive = hoveredIndex === i;
          const palette = STATUS_COLOR[item.status];
          const isOriginal = i < initialCount;
          const revealed = isOriginal
            ? revealOrder[i] < revealedCount
            : freshIndices.has(i);
          const r = revealed
            ? RADIUS + (isActive ? HOVER_PUSH : 0)
            : isOriginal ? RADIUS : RADIUS + 180;

          const displayText = isTyping
            ? item.name.slice(0, typeProgress[i])
            : item.name;

          return (
            <span
              key={`${item.name}-${i}`}
              onMouseEnter={() => setHoveredIndex(i)}
              onMouseLeave={() => setHoveredIndex(null)}
              className="absolute whitespace-nowrap cursor-pointer text-xs tracking-[0.18em] font-medium font-mono"
              style={{
                left: 0,
                top: 0,
                color: isActive ? palette.hover : palette.base,
                opacity: isFading ? 0 : revealed ? 1 : 0,
                transformOrigin: "0 0",
                transform: isLeft
                  ? `rotate(${angleDeg}deg) translateX(${r}px) rotate(180deg) translateX(-100%) translateY(-50%)`
                  : `rotate(${angleDeg}deg) translateX(${r}px) translateY(-50%)`,
                transition: isFading
                  ? "opacity 250ms ease"
                  : "transform 500ms cubic-bezier(0.16, 1, 0.3, 1), color 150ms ease, opacity 250ms ease",
              }}
            >
              {displayText}
            </span>
          );
        })}
      </div>

      <div
        className="absolute left-1/2 top-1/2 pointer-events-none z-30"
        style={{
          transform: hovered
            ? `translate(calc(-50% + ${hovered.pos.cos * CARD_OFFSET}px), calc(-50% + ${hovered.pos.sin * CARD_OFFSET}px))`
            : "translate(-50%, -50%)",
          opacity: hovered ? 1 : 0,
          transition:
            "transform 350ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms ease",
        }}
      >
        <div className="flex items-center gap-2 mb-1.5">
          {hovered && (
            <>
              <div
                className="h-1.5 w-1.5 rounded-full"
                style={{
                  backgroundColor:
                    hovered.item.status === "compromised"
                      ? "rgb(220,60,60)"
                      : hovered.item.status === "new"
                        ? "rgb(163,230,53)"
                        : hovered.item.status === "secured"
                          ? "rgb(200,200,200)"
                          : "rgb(115,115,115)",
                }}
              />
              <span
                className="text-[9px] tracking-[0.2em] font-mono uppercase"
                style={{
                  color:
                    hovered.item.status === "compromised"
                      ? "rgb(220,60,60)"
                      : hovered.item.status === "new"
                        ? "rgb(163,230,53)"
                        : "rgb(163,163,163)",
                }}
              >
                {STATUS_LABEL[hovered.item.status]}
              </span>
            </>
          )}
        </div>
        <div className="flex shadow-2xl">
          <div
            className="bg-white flex flex-col justify-between p-4"
            style={{ width: 140, height: 90 }}
          >
            <span className="text-[7px] tracking-[0.2em] text-neutral-400 font-mono uppercase">
              {hovered
                ? `INSTA_${String(hovered.item.code).padStart(2, "0")}_STG01-1`
                : "\u00A0"}
            </span>
            <span className="text-lg font-medium text-neutral-900 leading-tight">
              {hovered?.item.category ?? "\u00A0"}
            </span>
          </div>
          <div
            className="bg-white flex flex-col justify-between p-4 border-l border-neutral-200"
            style={{ width: 100, height: 90 }}
          >
            <div className="flex justify-between items-start">
              <span className="text-[7px] tracking-[0.2em] text-neutral-400 font-mono">
                {hovered ? `SGQA_RF_${hovered.item.code}` : "\u00A0"}
              </span>
            </div>
            <span className="text-3xl font-medium text-neutral-900 leading-none">
              {hovered?.item.code ?? "\u00A0"}
            </span>
          </div>
        </div>
      </div>

      <div className="absolute bottom-6 right-8 flex items-center gap-2">
        <span className="text-lime-600 text-xs">&#9679;</span>
        <span className="text-neutral-600 text-xs tracking-widest font-mono">
          blackwall.med
        </span>
      </div>
    </div>
  );
};

export default VaultPage;
