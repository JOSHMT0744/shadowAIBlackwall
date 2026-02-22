"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import BlackwallLogo from "@/components/BlackwallLogo";

interface VaultSummary {
  id: string;
  name: string;
  code: number;
  itemCount: number;
}

const CorePage = () => {
  const [vaults, setVaults] = useState<VaultSummary[]>([]);
  const [selectedVault, setSelectedVault] = useState<VaultSummary | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isHovering, setIsHovering] = useState(false);
  const [terminateHover, setTerminateHover] = useState(false);
  const trapRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  }, []);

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

      {/* Trapezoid + revealed panel — flush to top */}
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

        {/* Trapezoid tab — pushed down by the panel above */}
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
      <div className="flex-1 min-h-0 flex items-center justify-center relative">
        <div
          className="flex flex-col items-center gap-4 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{
            opacity: 1,
            transform: active ? "translateY(0)" : "translateY(8px)",
          }}
        >
          {active ? (
            <>
              <div className="flex items-center gap-2 mb-2">
                <div
                  className="w-2 h-2 rounded-full bg-red-500"
                  style={{ animation: "pulse-dot 2s ease-in-out infinite" }}
                />
                <span className="text-[10px] tracking-[0.25em] font-mono text-red-400/80 uppercase">
                  Active Simulation
                </span>
              </div>
              <h1 className="text-6xl font-unique text-lime-400 tracking-wide">
                {selectedVault!.name}
              </h1>
              <div className="flex items-center gap-6 mt-2">
                <div className="flex flex-col items-center">
                  <span className="text-3xl font-mono text-neutral-200">
                    {selectedVault!.itemCount}
                  </span>
                  <span className="text-[9px] tracking-[0.2em] font-mono text-neutral-600 uppercase">
                    Data Objects
                  </span>
                </div>
                <div className="w-px h-8 bg-neutral-700" />
                <div className="flex flex-col items-center">
                  <span className="text-3xl font-mono text-neutral-200">
                    {selectedVault!.code}
                  </span>
                  <span className="text-[9px] tracking-[0.2em] font-mono text-neutral-600 uppercase">
                    Vault Code
                  </span>
                </div>
              </div>
            </>
          ) : (
            <>
              <span className="text-[11px] tracking-[0.3em] font-mono text-neutral-400 uppercase">
                No simulation active
              </span>
              <span className="text-[10px] tracking-[0.2em] font-mono text-neutral-500">
                Hover the selector above to choose a data vault
              </span>
            </>
          )}
        </div>

        <style>{`
          @keyframes pulse-dot {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.3; }
          }
        `}</style>
      </div>
    </div>
  );
};

export default CorePage;
