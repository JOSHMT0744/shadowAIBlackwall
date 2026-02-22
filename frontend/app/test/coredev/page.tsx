"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useGlitch } from "react-powerglitch";
import BlackwallLogo from "@/components/BlackwallLogo";

interface VaultSummary {
  id: string;
  name: string;
  code: number;
  itemCount: number;
}

const CorePage = () => {
  const [vaults, setVaults] = useState<VaultSummary[]>([]);
  const [selectedVault, setSelectedVault] = useState<VaultSummary | null>({
    id: "example",
    name: "NEXACORP",
    code: 4071,
    itemCount: 23,
  });
  const [isOpen, setIsOpen] = useState(false);
  const [isHovering, setIsHovering] = useState(false);
  const [terminateHover, setTerminateHover] = useState(false);
  const [analyzeHover, setAnalyzeHover] = useState(false);
  const [analyzeOpen, setAnalyzeOpen] = useState(false);
  const [collapseHover, setCollapseHover] = useState(false);
  const [terminateFlash, setTerminateFlash] = useState(false);
  const trapRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const glitch = useGlitch({
    playMode: "manual",
    createContainers: false,
    hideOverflow: false,
    timing: { duration: 800, iterations: 1 },
    glitchTimeSpan: false,
    shake: { velocity: 20, amplitudeX: 0.08, amplitudeY: 0.04 },
    slice: { count: 10, velocity: 18, minHeight: 0.02, maxHeight: 0.2, hueRotate: false },
    pulse: false,
  });

  useEffect(() => {
    fetch("/api/vaults")
      .then((r) => r.json())
      .then((data: VaultSummary[]) => setVaults(data));
  }, []);

  const handleMouseEnter = useCallback(() => {
    if (selectedVault) return;
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setIsHovering(true);
    setIsOpen(true);
  }, [selectedVault]);

  const handleMouseLeave = useCallback(() => {
    if (selectedVault) return;
    setIsHovering(false);
    closeTimer.current = setTimeout(() => {
      setIsOpen(false);
    }, 300);
  }, [selectedVault]);

  const handleSelect = useCallback((vault: VaultSummary) => {
    setSelectedVault(vault);
    setIsOpen(false);
    setIsHovering(false);
  }, []);

  const handleTerminate = useCallback(() => {
    setSelectedVault(null);
    setTerminateHover(false);
    setTerminateFlash(true);
    glitch.startGlitch();
    setTimeout(() => glitch.stopGlitch(), 800);
    setTimeout(() => setTerminateFlash(false), 1000);
  }, [glitch]);

  const active = selectedVault !== null;
  const trapHeight = 48;

  return (
    <div className="w-full h-screen bg-neutral-800 flex flex-col text-neutral-50 overflow-hidden relative">
      {/* Breadcrumb bar */}
      <div className="w-full px-8 py-3 flex items-center shrink-0 relative z-30">
        <div className="flex items-center gap-1.5 text-xs font-mono tracking-wider">
          <Link
            href="/menu"
            className="flex items-center gap-1.5 text-neutral-500 hover:text-neutral-300 transition-colors"
          >
            <BlackwallLogo size={16} fill="currentColor" />
            BLACKWALL
          </Link>
          <span className="text-neutral-600">&gt;</span>
          <span className="text-neutral-300">Core</span>
        </div>
      </div>

      {/* Top trapezoid + revealed panel — flush to top */}
      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center"
        ref={trapRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {/* Rectangular panel — revealed as trapezoid slides down */}
        <div
          className="overflow-hidden transition-all duration-600 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{
            width: active ? 240 : 220,
            maxHeight: isOpen && !active ? Math.max(vaults.length, 1) * 56 + 32 : 0,
            opacity: isOpen && !active ? 1 : 0,
          }}
        >
          <div className="bg-lime-400 flex flex-col py-3">
            {vaults.length === 0 && (
              <span className="text-neutral-950/40 text-[10px] tracking-[0.2em] font-mono text-center py-4">
                NO VAULTS AVAILABLE
              </span>
            )}
            {vaults.map((vault) => (
              <button
                key={vault.id}
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelect(vault);
                }}
                className="w-full py-3.5 px-6 flex items-center justify-between gap-4 hover:bg-lime-500/50 transition-colors cursor-pointer group"
              >
                <span className="text-sm tracking-[0.12em] font-mono text-neutral-950 transition-colors">
                  {vault.name}
                </span>
                <span className="text-[10px] tracking-wider font-mono text-neutral-950/50 group-hover:text-neutral-950/80 transition-colors">
                  {vault.itemCount} obj
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Top trapezoid tab */}
        <div
          onClick={active ? handleTerminate : undefined}
          onMouseEnter={() => active && setTerminateHover(true)}
          onMouseLeave={() => setTerminateHover(false)}
          className="relative flex items-center justify-center select-none transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{
            width: active ? 240 : 220,
            height: trapHeight,
            cursor: active ? "pointer" : "default",
          }}
        >
          <div
            className="absolute inset-0 transition-all duration-300"
            style={{
              clipPath: "polygon(0% 0%, 100% 0%, 90% 100%, 10% 100%)",
              background: active
                ? terminateHover
                  ? "rgba(220, 60, 60, 0.8)"
                  : "rgba(220, 60, 60, 0.15)"
                : isHovering
                  ? "rgb(163, 230, 53)"
                  : "rgb(115, 115, 115)",
            }}
          />
          <div
            className="absolute transition-all duration-300"
            style={{
              top: 0,
              left: 1,
              right: 1,
              bottom: 1,
              clipPath: "polygon(0% 0%, 100% 0%, 90% 100%, 10% 100%)",
              background: active
                ? terminateHover
                  ? "rgba(180, 40, 40, 0.7)"
                  : "rgba(120, 30, 30, 0.12)"
                : isHovering
                  ? "rgb(163, 230, 53)"
                  : "rgb(38, 38, 38)",
            }}
          />
          <span
            className="relative z-10 text-[11px] tracking-[0.2em] font-mono uppercase transition-colors duration-300"
            style={{
              color: active
                ? terminateHover
                  ? "rgba(255, 255, 255, 0.95)"
                  : "rgba(220, 60, 60, 0.35)"
                : isHovering
                  ? "rgb(23, 23, 23)"
                  : "rgb(163, 163, 163)",
            }}
          >
            {active ? "Terminate" : "Start Sim"}
          </span>
        </div>
      </div>

      {/* Page body */}
      <div className="flex-1 min-h-0 flex flex-col gap-4 px-8 py-6 pt-16 pb-6">
        {/* Top row — two content panels */}
        <div className="flex-1 min-h-0 flex gap-4">
          <div
            ref={glitch.ref}
            className="rounded-lg border border-neutral-600 overflow-visible relative transition-colors duration-500"
            style={{
              backgroundColor: !active ? "rgb(25, 5, 5)" : "rgb(48, 48, 48)",
              width: "55%",
              animation: terminateFlash ? "terminateShake 0.6s ease-in-out" : "none",
            }}
          >
            {/* Terminate flash overlay */}
            <div
              className="absolute inset-0 z-20 pointer-events-none transition-opacity duration-200"
              style={{
                backgroundColor: "rgb(220, 40, 40)",
                opacity: terminateFlash ? 0.25 : 0,
              }}
            />
            {/* Subtle red blocks — only when active */}
            <div
              className="absolute inset-0 transition-opacity duration-500"
              style={{ opacity: !active ? 1 : 0 }}
            >
              <div className="absolute rounded" style={{ top: "3%", left: "3%", width: "55%", height: "14%", backgroundColor: "rgba(80, 10, 10, 0.04)" }} />
              <div className="absolute rounded" style={{ top: "5%", left: "40%", width: "55%", height: "12%", backgroundColor: "rgba(100, 15, 10, 0.03)" }} />
              <div className="absolute rounded" style={{ top: "14%", left: "3%", width: "35%", height: "20%", backgroundColor: "rgba(60, 8, 5, 0.05)" }} />
              <div className="absolute rounded" style={{ top: "18%", left: "28%", width: "50%", height: "15%", backgroundColor: "rgba(90, 12, 8, 0.03)" }} />
              <div className="absolute rounded" style={{ top: "22%", left: "60%", width: "36%", height: "16%", backgroundColor: "rgba(75, 8, 6, 0.04)" }} />
              <div className="absolute rounded" style={{ top: "34%", left: "5%", width: "48%", height: "12%", backgroundColor: "rgba(85, 10, 8, 0.04)" }} />
              <div className="absolute rounded" style={{ top: "38%", left: "35%", width: "60%", height: "14%", backgroundColor: "rgba(70, 8, 8, 0.03)" }} />
              <div className="absolute rounded" style={{ top: "48%", left: "3%", width: "40%", height: "16%", backgroundColor: "rgba(65, 7, 5, 0.05)" }} />
              <div className="absolute rounded" style={{ top: "52%", left: "32%", width: "42%", height: "12%", backgroundColor: "rgba(95, 12, 10, 0.03)" }} />
              <div className="absolute rounded" style={{ top: "50%", left: "58%", width: "38%", height: "18%", backgroundColor: "rgba(80, 10, 6, 0.04)" }} />
              <div className="absolute rounded" style={{ top: "66%", left: "3%", width: "60%", height: "11%", backgroundColor: "rgba(70, 8, 5, 0.04)" }} />
              <div className="absolute rounded" style={{ top: "68%", left: "45%", width: "50%", height: "14%", backgroundColor: "rgba(90, 10, 8, 0.03)" }} />
              <div className="absolute rounded" style={{ top: "78%", left: "3%", width: "45%", height: "13%", backgroundColor: "rgba(60, 6, 5, 0.04)" }} />
              <div className="absolute rounded" style={{ top: "80%", left: "38%", width: "58%", height: "10%", backgroundColor: "rgba(85, 10, 8, 0.03)" }} />
              <div className="absolute rounded" style={{ top: "88%", left: "8%", width: "50%", height: "10%", backgroundColor: "rgba(75, 8, 6, 0.04)" }} />
            </div>

            {/* Data unscrambled card — only when active */}
            <div
              className="absolute inset-0 z-10 flex items-center justify-center px-8 transition-opacity duration-500"
              style={{ opacity: !active ? 1 : 0, pointerEvents: !active ? "auto" : "none" }}
            >
              <div className="flex gap-6 max-w-lg w-full items-end">
                {/* Head icon with lock→unlock animation */}
                <div className="shrink-0 relative" style={{ width: 120, height: 196 }}>
                  <svg className="w-full h-full" viewBox="90 70 220 260" fill="rgba(180, 30, 30, 0.25)" preserveAspectRatio="xMidYMax meet">
                    <path d="M166 71.764c-.943.134-3.771.513-6.286.842-18.38 2.406-33.052 11.131-45.923 27.309-15.004 18.86-20.27 34.381-20.287 59.799-.015 22.088 2.021 29.262 13.543 47.715 21.987 35.213 22.574 58.624 2.544 101.428-5.398 11.536-8.417 18.732-8.084 19.27.151.244 25.058.444 55.349.444h55.074l.376-2.714c2.028-14.618 5.851-23.858 12.785-30.901 5.013-5.091 7.899-5.535 24.407-3.752 27.238 2.943 33.735-.214 34.819-16.918.501-7.723.648-8.191 3.675-11.65 3.9-4.456 4.506-6.695 2.853-10.538l-1.275-2.963 1.501-1.181c4.053-3.188 4.901-6.694 3.184-13.168-1.141-4.304-.585-5.265 4.611-7.968 10.62-5.525 10.536-7.647-.946-23.987-11.658-16.59-12.887-19.972-11.02-30.318 2.351-13.033 1.757-21.777-2.622-38.587-9.223-35.401-34.106-53.193-85.421-61.073-5.717-.878-28.929-1.647-32.857-1.089" />
                  </svg>
                  {/* Lock — fades out */}
                  <svg
                    className="absolute left-1/2 -translate-x-1/2"
                    style={{ width: 52, height: 52, bottom: "24%", animation: "lockFadeOut 2s ease-in-out infinite" }}
                    viewBox="0 0 32 32"
                    fill="none"
                    stroke="rgb(200, 50, 50)"
                    strokeWidth="1.2"
                  >
                    <path d="M17.5,21.5c0,0.704-0.487,1.29-1.14,1.452V25c0,0.199-0.161,0.36-0.36,0.36s-0.36-0.161-0.36-0.36v-2.048c-0.654-0.162-1.14-0.748-1.14-1.452c0-0.828,0.672-1.5,1.5-1.5C16.828,20,17.5,20.672,17.5,21.5z M26.355,13v18c0,0.196-0.159,0.355-0.355,0.355H6c-0.196,0-0.355-0.159-0.355-0.355V13c0-0.196,0.159-0.355,0.355-0.355h4.64V6c0-2.956,2.404-5.36,5.36-5.36c2.955,0,5.36,2.404,5.36,5.36v6.645H26C26.196,12.645,26.355,12.804,26.355,13z M11.359,12.645h9.28V6c0-2.559-2.081-4.64-4.64-4.64S11.36,3.441,11.36,6L11.359,12.645z M6.355,13.355v17.289h19.289V13.355H6.355z" fill="rgb(200, 50, 50)" />
                  </svg>
                  {/* Unlock — fades in */}
                  <svg
                    className="absolute left-1/2 -translate-x-1/2"
                    style={{ width: 52, height: 52, bottom: "24%", animation: "unlockFadeIn 2s ease-in-out infinite" }}
                    viewBox="0 0 32 32"
                    fill="none"
                    stroke="rgb(200, 50, 50)"
                    strokeWidth="1.2"
                  >
                    <path d="M14.5,21.5c0-0.828,0.672-1.5,1.5-1.5c0.828,0,1.5,0.672,1.5,1.5c0,0.704-0.487,1.29-1.14,1.452V25c0,0.199-0.161,0.36-0.36,0.36s-0.36-0.161-0.36-0.36v-2.048C14.986,22.79,14.5,22.204,14.5,21.5z M26.355,13v18c0,0.196-0.159,0.355-0.355,0.355H6c-0.196,0-0.355-0.159-0.355-0.355V13c0-0.196,0.159-0.355,0.355-0.355h4.64V6c0-2.956,2.404-5.36,5.36-5.36S21.36,3.044,21.36,6h-0.72c0-2.559-2.081-4.64-4.64-4.64S11.36,3.442,11.36,6v6.645H26C26.196,12.645,26.355,12.804,26.355,13z M25.645,13.355H6.355v17.289h19.289V13.355H25.645z" fill="rgb(200, 50, 50)" />
                  </svg>
                </div>
                {/* Right content */}
                <div className="flex-1 flex flex-col gap-2">
                  {/* Top row */}
                  <div className="flex items-center">
                    <div className="flex-1 px-4 py-2" style={{ backgroundColor: "rgba(180, 30, 30, 0.25)" }}>
                      <span className="text-[10px] tracking-[0.2em] font-mono uppercase" style={{ color: "rgb(220, 60, 60)" }}>
                        Data Unscrambled
                      </span>
                    </div>
                    <div className="w-fit flex items-center gap-1.5 px-4">
                      <BlackwallLogo size={12} fill="rgb(220, 60, 60)" />
                      <span className="text-[9px] tracking-[0.15em] font-mono uppercase" style={{ color: "rgb(220, 60, 60)" }}>
                        Blackwall
                      </span>
                    </div>
                  </div>
                  {/* Main text — with border */}
                  <div
                    className="flex flex-col gap-1 px-4 py-4 border"
                    style={{ borderColor: "rgba(220, 60, 60, 0.2)" }}
                  >
                    <h2 className="text-3xl font-unique tracking-wide" style={{ color: "rgb(200, 50, 50)" }}>
                      Secrets Exposed
                    </h2>
                    <span className="text-[9px] tracking-[0.15em] font-mono uppercase" style={{ color: "rgba(200, 50, 50, 0.5)" }}>
                      Warning: Critical data exposure detected
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="rounded-lg border border-neutral-600" style={{ backgroundColor: "rgb(48, 48, 48)", width: "45%" }} />
        </div>

        <style>{`
          @keyframes lockFadeOut {
            0%, 40% { opacity: 1; }
            50%, 90% { opacity: 0; }
            100% { opacity: 1; }
          }
          @keyframes unlockFadeIn {
            0%, 40% { opacity: 0; }
            50%, 90% { opacity: 1; }
            100% { opacity: 0; }
          }
          @keyframes terminateShake {
            0% { transform: translate(0, 0); }
            10% { transform: translate(-3px, 1px); }
            20% { transform: translate(2px, -2px); }
            30% { transform: translate(-2px, 0px); }
            40% { transform: translate(3px, 2px); }
            50% { transform: translate(-1px, -1px); }
            60% { transform: translate(2px, 1px); }
            70% { transform: translate(-2px, -1px); }
            80% { transform: translate(1px, 1px); }
            90% { transform: translate(-1px, 0px); }
            100% { transform: translate(0, 0); }
          }
        `}</style>

        {/* Bottom row — slides up into place */}
        <div
          className="w-full shrink-0 flex flex-col items-center transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{
            height: analyzeOpen ? 180 : 0,
            opacity: analyzeOpen ? 1 : 0,
            transform: analyzeOpen ? "translateY(0)" : "translateY(40px)",
            overflow: analyzeOpen ? "visible" : "hidden",
          }}
        >
          <div
            className="w-full flex-1 rounded-lg border border-neutral-600"
            style={{ backgroundColor: "rgb(48, 48, 48)" }}
          />

          {/* Collapse trapezoid — overlaps border by 1px */}
          <div
            onClick={() => setAnalyzeOpen(false)}
            onMouseEnter={() => setCollapseHover(true)}
            onMouseLeave={() => setCollapseHover(false)}
            className="relative flex items-center justify-center select-none cursor-pointer shrink-0"
            style={{ width: 240, height: 28, marginTop: -1 }}
          >
            <div
              className="absolute inset-0 transition-all duration-300"
              style={{
                clipPath: "polygon(0% 0%, 100% 0%, 92% 100%, 8% 100%)",
                background: collapseHover ? "rgb(245, 245, 245)" : "rgb(115, 115, 115)",
              }}
            />
            <div
              className="absolute transition-all duration-300"
              style={{
                top: 0,
                left: 1,
                right: 1,
                bottom: 1,
                clipPath: "polygon(0% 0%, 100% 0%, 92% 100%, 8% 100%)",
                background: collapseHover ? "rgb(255, 255, 255)" : "rgb(48, 48, 48)",
              }}
            />
            <span
              className="relative z-10 text-[9px] tracking-[0.2em] font-mono uppercase transition-colors duration-300"
              style={{ color: collapseHover ? "rgb(23, 23, 23)" : "rgb(163, 163, 163)" }}
            >
              Collapse
            </span>
          </div>
        </div>
      </div>

      {/* Bottom trapezoid — "Analyze Progress", only when panel is closed */}
      {!analyzeOpen && (
        <div
          className="absolute bottom-0 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center"
          onMouseEnter={() => setAnalyzeHover(true)}
          onMouseLeave={() => setAnalyzeHover(false)}
        >
          <div
            onClick={() => setAnalyzeOpen(true)}
            className="relative flex items-center justify-center select-none cursor-pointer"
            style={{ width: 220, height: trapHeight }}
          >
            <div
              className="absolute inset-0 transition-all duration-300"
              style={{
                clipPath: "polygon(10% 0%, 90% 0%, 100% 100%, 0% 100%)",
                background: analyzeHover ? "rgb(245, 245, 245)" : "rgb(115, 115, 115)",
              }}
            />
            <div
              className="absolute transition-all duration-300"
              style={{
                top: 1,
                left: 1,
                right: 1,
                bottom: 0,
                clipPath: "polygon(10% 0%, 90% 0%, 100% 100%, 0% 100%)",
                background: analyzeHover ? "rgb(255, 255, 255)" : "rgb(38, 38, 38)",
              }}
            />
            <span
              className="relative z-10 text-[11px] tracking-[0.2em] font-mono uppercase transition-colors duration-300"
              style={{ color: analyzeHover ? "rgb(23, 23, 23)" : "rgb(163, 163, 163)" }}
            >
              Analyze Progress
            </span>
          </div>
          <div
            className="overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{
              width: 220,
              maxHeight: analyzeHover ? 10 : 0,
              opacity: analyzeHover ? 1 : 0,
            }}
          >
            <div className="bg-white h-2.5 w-full" />
          </div>
        </div>
      )}
    </div>
  );
};

export default CorePage;
