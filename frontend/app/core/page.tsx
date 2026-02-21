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
  }, []);

  const active = selectedVault !== null;

  return (
    <div className="w-full h-screen bg-neutral-800 flex flex-col text-neutral-50 overflow-hidden">
      {/* Breadcrumb bar — no bottom border */}
      <div className="w-full px-8 py-3 flex justify-between items-center shrink-0 relative">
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

        {/* Trapezoid anchor — centered in the topbar */}
        <div
          className="absolute left-1/2 -translate-x-1/2 top-full z-40"
          ref={trapRef}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          {/* Trapezoid tab */}
          <div
            onClick={active ? handleTerminate : undefined}
            className="relative flex items-center justify-center transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] select-none"
            style={{
              width: active ? 160 : 140,
              height: 32,
              clipPath: "polygon(8% 0%, 92% 0%, 100% 100%, 0% 100%)",
              background: active
                ? "rgba(220, 60, 60, 0.45)"
                : isHovering
                  ? "rgb(163, 230, 53)"
                  : "rgb(38, 38, 38)",
              border: "none",
              cursor: active ? "pointer" : "default",
            }}
          >
            <span
              className="text-[10px] tracking-[0.2em] font-mono uppercase transition-colors duration-300"
              style={{
                color: active
                  ? "rgba(255, 255, 255, 0.9)"
                  : isHovering
                    ? "rgb(23, 23, 23)"
                    : "rgb(163, 163, 163)",
              }}
            >
              {active ? "Terminate" : "Start Sim"}
            </span>
          </div>

          {/* Dropdown panel */}
          <div
            className="overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{
              maxHeight: isOpen && !active ? vaults.length * 44 + 24 : 0,
              opacity: isOpen && !active ? 1 : 0,
            }}
          >
            <div className="bg-neutral-900/95 backdrop-blur-sm border border-neutral-700/60 border-t-0 flex flex-col py-3">
              {vaults.length === 0 && (
                <span className="text-neutral-600 text-[10px] tracking-[0.2em] font-mono text-center py-3 px-6">
                  NO VAULTS AVAILABLE
                </span>
              )}
              {vaults.map((vault) => (
                <button
                  key={vault.id}
                  onClick={() => handleSelect(vault)}
                  className="w-full px-6 py-2.5 flex items-center justify-between gap-4 hover:bg-neutral-800 transition-colors cursor-pointer group"
                >
                  <span className="text-xs tracking-[0.15em] font-mono text-neutral-400 group-hover:text-lime-400 transition-colors">
                    {vault.name}
                  </span>
                  <span className="text-[9px] tracking-wider font-mono text-neutral-600 group-hover:text-neutral-400 transition-colors">
                    {vault.itemCount} obj
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Page body */}
      <div className="flex-1 min-h-0 flex items-center justify-center relative">
        <div
          className="flex flex-col items-center gap-4 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{
            opacity: active ? 1 : 0.15,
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
              <span className="text-[10px] tracking-[0.3em] font-mono text-neutral-600 uppercase">
                No simulation active
              </span>
              <span className="text-[9px] tracking-[0.2em] font-mono text-neutral-700">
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
