"use client";

import React, { Suspense, useRef, useEffect, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useGlitch } from "react-powerglitch";
import { generateMedCoName } from "@/lib/nameGenerator";

interface VaultSummary {
  id: string;
  name: string;
  code: number;
  itemCount: number;
}

const UploadCard = ({
  onClick,
  glitchTrigger,
}: {
  onClick: () => void;
  glitchTrigger: number;
}) => {
  const glitch = useGlitch({
    playMode: "manual",
    createContainers: false,
    hideOverflow: false,
    timing: {
      duration: 600,
      iterations: 1,
    },
    glitchTimeSpan: false,
    shake: {
      velocity: 15,
      amplitudeX: 0.05,
      amplitudeY: 0.02,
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

  useEffect(() => {
    if (glitchTrigger === 0) return;
    glitch.startGlitch();
    const t = setTimeout(() => glitch.stopGlitch(), 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glitchTrigger]);

  return (
    <div
      className="w-1/3 h-full opacity-50 cursor-pointer"
      onClick={onClick}
    >
      <div ref={glitch.ref} className="relative overflow-hidden w-full h-full">
        <div className="absolute inset-0 w-full h-full z-10 flex items-end p-4 px-8">
          <div className="w-full py-4 bg-neutral-800 border border-neutral-600 text-neutral-500 text-2xl flex items-center justify-center">
            Upload
          </div>
        </div>
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom left, transparent calc(50% - 0.75px), rgb(82,82,82) calc(50% - 0.75px), rgb(82,82,82) calc(50% + 0.75px), transparent calc(50% + 0.75px))",
          }}
        />
        <div className="absolute top-0 left-0 w-3 h-3 bg-neutral-600" />
        <div className="absolute bottom-0 right-0 w-3 h-3 bg-neutral-600" />
      </div>
    </div>
  );
};

const VaultCard = ({
  vault,
  onClick,
}: {
  vault: VaultSummary;
  onClick: () => void;
}) => (
  <div
    className="w-1/3 cursor-pointer h-full bg-neutral-900 border border-neutral-600 flex flex-col p-2"
    onClick={onClick}
  >
    <div className="flex-1 w-full flex flex-col justify-center items-center">
      <h2 className="text-5xl font-unique text-lime-400">{vault.name}</h2>
    </div>
    <div className="flex flex-col gap-1">
      <p className="text-xs text-neutral-300 tracking-wider">Data Objects</p>
      <div className="h-18 w-full flex space-x-2">
        <div className="w-full h-full bg-neutral-200">
          <div className="h-full w-full bg-neutral-50 justify-center p-2 flex flex-col">
            <h3 className="text-5xl text-neutral-900">{vault.itemCount}</h3>
          </div>
        </div>
      </div>
    </div>
  </div>
);

const NamingDialog = ({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string) => void;
}) => {
  const [name, setName] = useState(() => generateMedCoName());

  useEffect(() => {
    if (open) setName(generateMedCoName());
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/60" />
      <div
        className="relative bg-neutral-900 border border-neutral-600 p-8 flex flex-col gap-6 w-[420px]"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm tracking-[0.2em] text-neutral-400 font-mono uppercase">
          Create Vault
        </h3>
        <div className="flex flex-col gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="bg-neutral-800 border border-neutral-600 text-neutral-50 px-4 py-3 text-lg font-unique tracking-wide focus:outline-none focus:border-lime-400 transition-colors"
            autoFocus
          />
          <button
            onClick={() => setName(generateMedCoName())}
            className="text-xs text-neutral-500 hover:text-lime-400 tracking-[0.15em] font-mono self-start cursor-pointer transition-colors"
          >
            GENERATE NAME
          </button>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => {
              if (name.trim()) onCreate(name.trim());
            }}
            className="flex-1 py-3 bg-neutral-50 text-neutral-900 text-sm tracking-wider font-medium hover:bg-lime-400 transition-colors cursor-pointer"
          >
            CREATE
          </button>
          <button
            onClick={onClose}
            className="flex-1 py-3 border border-neutral-600 text-neutral-400 text-sm tracking-wider hover:text-neutral-50 transition-colors cursor-pointer"
          >
            CANCEL
          </button>
        </div>
      </div>
    </div>
  );
};

const NotchedCell = ({
  row,
  col,
  rows,
  cols,
  whiteOpacity,
}: {
  row: number;
  col: number;
  rows: number;
  cols: number;
  whiteOpacity: number;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const inset = 6;
  const len = 6;
  const color = "rgb(212, 212, 212)";

  useEffect(() => {
    const update = () => {
      if (ref.current) {
        const { width, height } = ref.current.getBoundingClientRect();
        setSize({ w: Math.round(width), h: Math.round(height) });
      }
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return (
    <div
      ref={ref}
      className="relative"
      style={{
        borderRight:
          col < cols - 1
            ? `1px solid ${whiteOpacity >= 1 ? "transparent" : color}`
            : "none",
        borderBottom:
          row < rows - 1
            ? `1px solid ${whiteOpacity >= 1 ? "transparent" : color}`
            : "none",
        transition: "border-color 400ms ease-in-out",
      }}
    >
      <div
        className="absolute z-10"
        style={{
          top: 0,
          left: 0,
          right: col < cols - 1 ? "-1px" : 0,
          bottom: row < rows - 1 ? "-1px" : 0,
          backgroundColor: "rgb(38, 38, 38)",
          opacity: whiteOpacity,
          transition: "opacity 400ms ease-in-out",
        }}
      />

      {size.w > 0 && size.h > 0 && (
        <svg
          className="absolute inset-0"
          width={size.w}
          height={size.h}
          viewBox={`0 0 ${size.w} ${size.h}`}
          shapeRendering="crispEdges"
          style={{
            opacity: 1 - whiteOpacity,
            transition: "opacity 400ms ease-in-out",
          }}
        >
          <line
            x1={inset}
            y1={inset}
            x2={inset + len}
            y2={inset}
            stroke={color}
            strokeWidth="1"
          />
          <line
            x1={inset}
            y1={inset}
            x2={inset}
            y2={inset + len}
            stroke={color}
            strokeWidth="1"
          />

          <line
            x1={size.w - inset - len}
            y1={size.h - inset}
            x2={size.w - inset}
            y2={size.h - inset}
            stroke={color}
            strokeWidth="1"
          />
          <line
            x1={size.w - inset}
            y1={size.h - inset - len}
            x2={size.w - inset}
            y2={size.h - inset}
            stroke={color}
            strokeWidth="1"
          />
        </svg>
      )}
    </div>
  );
};

const TOTAL = 3200;
const MAX_UPLOAD_SLOTS = 4;

const Page = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isIntro = searchParams.get("intro") === "1";
  const cols = 12;
  const rows = 8;
  const maxDiag = cols - 1 + rows - 1;
  const [visible, setVisible] = useState(!isIntro);
  const [activeDiag, setActiveDiag] = useState(isIntro ? -1 : maxDiag);
  const [transitionDone, setTransitionDone] = useState(!isIntro);
  const [contentVisible, setContentVisible] = useState(!isIntro);

  const [progress, setProgress] = useState(0);
  const [topNum, setTopNum] = useState(0);
  const [botNum, setBotNum] = useState(0);
  const progressRef = useRef(0);

  const [vaults, setVaults] = useState<VaultSummary[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);

  const uploadSlotCount = Math.max(0, MAX_UPLOAD_SLOTS - Math.max(0, vaults.length - 1));
  const [glitchTriggers, setGlitchTriggers] = useState([0, 0, 0, 0]);

  useEffect(() => {
    fetch("/api/vaults")
      .then((r) => r.json())
      .then((data: VaultSummary[]) => setVaults(data));
  }, []);

  const triggerRandomGlitch = useCallback(() => {
    if (uploadSlotCount === 0) return;
    const idx = Math.floor(Math.random() * uploadSlotCount);
    setGlitchTriggers((prev) => {
      const next = [...prev];
      next[idx]++;
      return next;
    });
  }, [uploadSlotCount]);

  useEffect(() => {
    if (!transitionDone) return;
    let timeout: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const delay = 1500 + Math.random() * 2000;
      timeout = setTimeout(() => {
        triggerRandomGlitch();
        schedule();
      }, delay);
    };
    schedule();
    return () => clearTimeout(timeout);
  }, [transitionDone, triggerRandomGlitch]);

  useEffect(() => {
    if (!isIntro) return;

    setVisible(false);
    setActiveDiag(-1);
    setTransitionDone(false);
    setContentVisible(false);

    const raf = requestAnimationFrame(() => setVisible(true));

    let interval: ReturnType<typeof setInterval> | undefined;
    const startTimeout = setTimeout(() => {
      let diag = 0;
      interval = setInterval(() => {
        setActiveDiag(diag);
        diag++;
        if (diag > maxDiag) {
          if (interval) clearInterval(interval);
          interval = undefined;
        }
      }, 80);
    }, 300);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(startTimeout);
      if (interval) clearInterval(interval);
    };
  }, [maxDiag, isIntro]);

  useEffect(() => {
    if (activeDiag !== maxDiag) return;
    const t = setTimeout(() => setTransitionDone(true), 400);
    return () => clearTimeout(t);
  }, [activeDiag, maxDiag]);

  useEffect(() => {
    if (!transitionDone) return;
    const raf = requestAnimationFrame(() => setContentVisible(true));
    return () => cancelAnimationFrame(raf);
  }, [transitionDone]);

  useEffect(() => {
    if (!transitionDone) return;
    let alive = true;
    let interval: ReturnType<typeof setInterval> | undefined;
    let resetTimeout: ReturnType<typeof setTimeout> | undefined;

    const startCycle = () => {
      if (!alive) return;
      progressRef.current = 0;
      setProgress(0);

      interval = setInterval(() => {
        if (!alive) { clearInterval(interval!); return; }
        const next = Math.min(progressRef.current + Math.floor(Math.random() * 18) + 3, TOTAL);
        progressRef.current = next;
        setProgress(next);

        if (next >= TOTAL) {
          clearInterval(interval!);
          interval = undefined;
          resetTimeout = setTimeout(() => startCycle(), 2000);
        }
      }, 50);
    };

    startCycle();

    return () => {
      alive = false;
      if (interval) clearInterval(interval);
      if (resetTimeout) clearTimeout(resetTimeout);
    };
  }, [transitionDone]);

  useEffect(() => {
    const ratio = progress / TOTAL;
    setTopNum(Math.floor(ratio * 47));
    setBotNum(Math.floor(ratio * 12));
  }, [progress]);

  const handleCreateVault = useCallback(
    async (name: string) => {
      setDialogOpen(false);
      const res = await fetch("/api/vaults", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const created = await res.json();
      if (created.id) {
        setVaults((prev) => [...prev, created]);
        router.push(`/vault/${created.id}`);
      }
    },
    [router]
  );

  const firstVault = vaults[0];
  const extraVaults = vaults.slice(1);

  const botRowSlots: React.ReactNode[] = [];
  let uploadIdx = 0;

  for (let i = 0; i < 3; i++) {
    if (i < extraVaults.length) {
      botRowSlots.push(
        <VaultCard
          key={extraVaults[i].id}
          vault={extraVaults[i]}
          onClick={() => router.push(`/vault/${extraVaults[i].id}`)}
        />
      );
    } else {
      botRowSlots.push(
        <UploadCard
          key={`upload-bot-${i}`}
          onClick={() => setDialogOpen(true)}
          glitchTrigger={glitchTriggers[uploadIdx++]}
        />
      );
    }
  }

  return (
    <div className={`w-screen h-screen relative overflow-hidden ${isIntro ? "bg-white" : "bg-neutral-800"}`}>
      <div
        className={`absolute inset-0 grid transition-opacity duration-200 ease-in ${
          visible ? "opacity-100" : "opacity-0"
        }`}
        style={{
          gridTemplateColumns: `repeat(${cols}, 1fr)`,
          gridTemplateRows: `repeat(${rows}, 1fr)`,
        }}
      >
        {Array.from({ length: cols * rows }).map((_, i) => {
          const row = Math.floor(i / cols);
          const col = i % cols;
          const diag = row + col;
          const whiteOpacity = activeDiag >= diag ? 1 : 0;
          return (
            <NotchedCell
              key={i}
              row={row}
              col={col}
              rows={rows}
              cols={cols}
              whiteOpacity={whiteOpacity}
            />
          );
        })}
      </div>

      {transitionDone && (
        <>
          <style>{`
            @keyframes blink {
              0%, 100% { opacity: 1; }
              50% { opacity: 0.2; }
            }
            @keyframes helixScroll {
              0% { transform: translateY(0); }
              100% { transform: translateY(-50%); }
            }
          `}</style>
          <div
            className={[
              "absolute inset-0 z-20 w-full h-full",
              "transition-all duration-500 ease-out",
              contentVisible
                ? "opacity-100 translate-y-0"
                : "opacity-0 translate-y-2",
            ].join(" ")}
          >
            <div className="bg-neutral-800 w-full h-full p-16 space-y-6">
              <div className="h-1/2 w-full flex space-x-4">
                {firstVault ? (
                  <VaultCard
                    vault={firstVault}
                    onClick={() => router.push(`/vault/${firstVault.id}`)}
                  />
                ) : (
                  <div className="w-1/3 cursor-pointer h-full bg-neutral-900 border border-neutral-600 flex flex-col p-2 items-center justify-center">
                    <span className="text-neutral-600 text-xs tracking-[0.2em] font-mono">
                      NO VAULTS
                    </span>
                  </div>
                )}
                <div
                  className="w-1/3 cursor-pointer h-full bg-neutral-320 flex flex-col p-2"
                  onClick={() => router.push("/core")}
                >
                  <div className="bg-neutral-50 text-sm py-2 px-4 w-fit flex space-x-2 items-center">
                    <div
                      className="w-2 h-2 bg-neutral-950 rounded-full"
                      style={{ animation: "blink 2s ease-in-out infinite" }}
                    />
                    <span>ACTIVE SIMULATION</span>
                  </div>
                  <div className="flex-1 w-full flex justify-center items-center text-center">
                    <h2 className="text-7xl font-unique">SIM</h2>
                  </div>
                  <div className="h-18 w-full flex space-x-2">
                    <div className="w-7/8 h-full bg-neutral-200">
                      <div
                        className="h-full bg-neutral-50 p-2 flex flex-col transition-[width] duration-100 ease-linear"
                        style={{ width: `${(progress / TOTAL) * 100}%` }}
                      >
                        <h3 className="text-3xl">{Math.floor((progress / TOTAL) * 100)}%</h3>
                        <p className="text-xs">{progress}/{TOTAL}</p>
                      </div>
                    </div>
                    <div className="flex-1 h-full flex flex-col">
                      <div className="w-full h-2/3 text-sm items-center p-1 bg-neutral-50 flex flex-col">
                        <span>{topNum}</span>
                        <span className="border-neutral-300 w-1/2 border"></span>
                        <span>{botNum}</span>
                      </div>
                      <div className="w-full h-1/3 bg-neutral-950 text-neutral-50 text-center tracking-tight">
                        ONI
                      </div>
                    </div>
                  </div>
                </div>
                <div
                  className="w-1/3 cursor-pointer h-full bg-neutral-320 flex flex-col p-2"
                  onClick={() => router.push("/emission")}
                >
                  <div className="bg-neutral-50 text-sm py-2 px-4 w-fit flex space-x-2 items-center">
                    <div
                      className="w-2 h-2 bg-lime-400 rounded-full"
                      style={{ animation: "blink 2s ease-in-out infinite" }}
                    />
                    <span>DAEMON EMISSIONS</span>
                  </div>
                  <div className="flex-1 w-full relative overflow-hidden">
                    <div
                      style={{ animation: "helixScroll 10s linear infinite" }}
                      className="flex flex-col items-center"
                    >
                      {[...Array(2)].map((_, dup) => {
                        const bases = ["T", "C", "G", "A", "G", "A", "T", "C", "G", "T", "A", "C"];
                        const comps: Record<string, string> = { T: "A", A: "T", C: "G", G: "C" };
                        const steps = 12;
                        return bases.map((b, i) => {
                          const t = (i % steps) / steps;
                          const raw = Math.sin(t * Math.PI);
                          const spread = Math.pow(raw, 0.6);
                          const gap = Math.round(spread * 12);
                          const c = comps[b];
                          if (gap === 0) {
                            return (
                              <div
                                key={`${dup}-${i}`}
                                className="flex justify-center font-unique text-xl text-neutral-950"
                                style={{ lineHeight: "1.8" }}
                              >
                                <span>{b}{c}</span>
                              </div>
                            );
                          }
                          const dots = "·".repeat(gap);
                          return (
                            <div
                              key={`${dup}-${i}`}
                              className="flex justify-center font-unique text-xl text-neutral-950 whitespace-nowrap"
                              style={{ lineHeight: "1.8" }}
                            >
                              <span>{b}</span>
                              <span className="text-sm flex items-center mx-1">{dots}</span>
                              <span>{c}</span>
                            </div>
                          );
                        });
                      })}
                    </div>
                    <div
                      className="absolute top-0 left-0 right-0 h-20 pointer-events-none z-10"
                      style={{ background: "linear-gradient(to bottom, #c8c8c8 30%, transparent)" }}
                    />
                    <div
                      className="absolute bottom-0 left-0 right-0 h-20 pointer-events-none z-10"
                      style={{ background: "linear-gradient(to top, #c8c8c8 30%, transparent)" }}
                    />
                  </div>
                  <div className="h-18 w-full flex space-x-2">
                    <div className="w-7/8 h-full bg-neutral-200">
                      <div className="h-full w-full bg-neutral-50 p-2 flex flex-col">
                        <h3 className="text-3xl">10</h3>
                        <p className="text-xs">Agents</p>
                      </div>
                    </div>
                    <div className="flex-1 h-full flex flex-col">
                      <div className="w-full h-2/3 text-sm items-center p-1 bg-neutral-50 flex flex-col">
                        <span>5</span>
                        <span className="border-neutral-300 w-1/2 border"></span>
                        <span>5</span>
                      </div>
                      <div className="w-full h-1/3 bg-neutral-950 text-neutral-50 text-center tracking-tight">
                        GEN
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="h-1/2 w-full flex space-x-4">
                {botRowSlots}
              </div>
            </div>
          </div>

          <NamingDialog
            open={dialogOpen}
            onClose={() => setDialogOpen(false)}
            onCreate={handleCreateVault}
          />
        </>
      )}
    </div>
  );
};

const PageWrapper = () => (
  <Suspense fallback={<div className="w-screen h-screen bg-neutral-800" />}>
    <Page />
  </Suspense>
);

export default PageWrapper;
