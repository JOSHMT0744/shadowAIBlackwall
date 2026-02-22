"use client";

import React, { Suspense, useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useGlitch } from "react-powerglitch";
import { AnimatePresence, motion } from "framer-motion";
import BlackwallLogo from "@/components/BlackwallLogo";
import DevilHead from "@/components/DevilHead";
import EmissionPanel from "@/components/EmissionPanel";
import ConnectionCheck from "@/components/ConnectionCheck";
import { renderBlock, Block, blocksToPlainText, markBlocksWithManifest, manifestToAbstractions, markdownToBlocks } from "@/lib/scrambleParser";
import { getRedaction, startRedaction } from "@/lib/redactionCache";

interface VaultSummary {
  id: string;
  name: string;
  code: number;
  itemCount: number;
}

// ── Default content (fallback when backend is unavailable) ──────────────────

const DEFAULT_CONTENT: Block[] = [
  {
    type: "title",
    text: "{{Cash flow}} and liquidity forecast",
  },
  { type: "h2", text: "Executive Summary" },
  {
    type: "p",
    text: "Acme Equity closed Q3 2025 with a **strong {{cash}} position of €18.4M**, reflecting stable revenue growth and disciplined expense management.",
  },
  {
    type: "p",
    text: "While revenue has remained consistent with projections, **operating expenses increased by 7% QoQ**, driven by higher marketing spend related to the launch of new products.",
  },
  {
    type: "p",
    text: "Liquidity remains healthy, with **7.8 months of runway** at the current burn rate. However, upcoming capital expenditures and a planned office expansion in {{Berlin}} are expected to reduce liquidity to **5.5 months by mid-Q2 2026**, unless offset by increased revenue or external financing.",
  },
  { type: "h2", text: "{{Financial}} Overview" },
  { type: "h3", text: "Revenue Performance" },
  {
    type: "p",
    text: "Q3 2025 revenue totaled €9.2M, a 4% increase year-over-year and in line with management's forecasts. The primary drivers of growth were continued expansion in the DACH region and successful upselling to existing institutional clients. Recurring revenue accounted for 82% of total revenue, underscoring the stability of the business model.",
  },
  { type: "h3", text: "Expense breakdown" },
  {
    type: "p",
    text: "Operating expenses for the quarter reached €7.1M, up from €6.6M in Q2 2025. The main contributors to this increase were:",
  },
  {
    type: "list",
    items: [
      "**Personnel costs:** Up 9% QoQ, reflecting the addition of {{12 FTEs}} in engineering and product management.",
      "**Marketing and sales:** Increased by 11% due to the launch campaign for the AI-driven portfolio analysis tool.",
      "**General and administrative:** Remained stable, with minor increases related to legal and compliance costs.",
    ],
  },
];

const DEFAULT_ABSTRACTIONS: Record<string, string> = {
  "Cash flow": "Financial Metric",
  cash: "currency",
  Berlin: "German City",
  Financial: "Monetary",
  "12 FTEs": "employee count",
};

// ── Layout constants ────────────────────────────────────────────────────────

type PagePhase = "loading" | "scrambling" | "exposed" | "settled";

const UPLOAD_SEGMENTS = 20;
const UPLOAD_TOTAL_MB = 62.05;
const UPLOAD_FILL_MS = 140;

const CONN_VW = 1000;
const CONN_H = 65;

const CONN_SRC = Array.from({ length: 10 }, (_, i) =>
  450 + (100 / 11) * (i + 1)
);

const CONN_DST_L = Array.from({ length: 6 }, (_, i) =>
  (570 / 7) * (i + 1)
);

const CONN_DST_R = Array.from({ length: 4 }, (_, i) =>
  630 + (345 / 5) * (i + 1)
);

const CONN_LINKS: { src: number; dx: number }[] = [
  { src: 0, dx: CONN_DST_R[3] },
  { src: 1, dx: CONN_DST_L[0] },
  { src: 2, dx: CONN_DST_L[1] },
  { src: 3, dx: CONN_DST_R[0] },
  { src: 4, dx: CONN_DST_L[5] },
  { src: 5, dx: CONN_DST_R[2] },
  { src: 6, dx: CONN_DST_L[2] },
  { src: 7, dx: CONN_DST_L[3] },
  { src: 8, dx: CONN_DST_R[1] },
  { src: 9, dx: CONN_DST_L[4] },
];

function buildConnPath(srcIdx: number, dx: number) {
  const sx = CONN_SRC[srcIdx];
  const sy = 2;
  const dy = CONN_H - 2;
  const drop = 3;
  const bend = 28;
  const y1 = sy + drop;
  const y2 = dy - drop;
  return `M${sx} ${sy} L${sx} ${y1} C${sx} ${y1 + bend}, ${dx} ${y2 - bend}, ${dx} ${y2} L${dx} ${dy}`;
}

// ── Core Page ───────────────────────────────────────────────────────────────

const CorePage = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [docContent, setDocContent] = useState<Block[]>(DEFAULT_CONTENT);
  const [docAbstractions, setDocAbstractions] = useState<Record<string, string>>(DEFAULT_ABSTRACTIONS);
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
  const [connHover, setConnHover] = useState(false);
  const [connOpen, setConnOpen] = useState(false);
  const [terminateFlash, setTerminateFlash] = useState(false);
  const [devilDissolving, setDevilDissolving] = useState(false);
  const [devilDead, setDevilDead] = useState(false);
  const [terminateKilled, setTerminateKilled] = useState(false);
  const [postSecureTerminate, setPostSecureTerminate] = useState(false);
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [loadSlide, setLoadSlide] = useState(0);
  const [loadFilled, setLoadFilled] = useState(0);
  const [phase, setPhase] = useState<PagePhase>("loading");
  const [resetKey, setResetKey] = useState(0);
  const trapRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [breathing, setBreathing] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [savePhase, setSavePhase] = useState(0);

  // ── Connection breathing animation ──────────────────────────────────────

  useEffect(() => {
    if (!selectedVault) {
      setBreathing(new Set());
      return;
    }
    const interval = setInterval(() => {
      const idx = Math.floor(Math.random() * CONN_LINKS.length);
      setBreathing(prev => new Set(prev).add(idx));
      setTimeout(() => {
        setBreathing(prev => {
          const next = new Set(prev);
          next.delete(idx);
          return next;
        });
      }, 2000);
    }, 1500);
    return () => clearInterval(interval);
  }, [selectedVault]);

  const glitch = useGlitch({
    playMode: "manual",
    createContainers: false,
    hideOverflow: false,
    timing: { duration: 600, iterations: 1 },
    glitchTimeSpan: false,
    shake: { velocity: 15, amplitudeX: 0.05, amplitudeY: 0.02 },
    slice: { count: 6, velocity: 12, minHeight: 0.02, maxHeight: 0.15, hueRotate: false },
    pulse: false,
  });

  useEffect(() => {
    fetch("/api/vaults")
      .then((r) => r.json())
      .then((data: VaultSummary[]) => setVaults(data));
  }, []);

  // ── Backend-driven loading: fetch redaction when loading phase begins ───

  useEffect(() => {
    if (phase !== "loading") return;
    let cancelled = false;

    const docParam = searchParams.get("doc");
    const vaultParam = searchParams.get("vault") ?? selectedVault?.id ?? null;
    const docIdxParam = searchParams.get("docIdx");

    console.log("[CORE] Loading phase started. docParam:", docParam, "vaultParam:", vaultParam, "docIdxParam:", docIdxParam);

    (async () => {
      let usedBackend = false;
      let contentBlocks: Block[] | null = null;
      let resolvedDocIdx = docIdxParam;

      // 1) Fetch the actual document content from the vault API
      if (vaultParam && docParam) {
        // If docIdx not in URL, look it up by name
        if (!resolvedDocIdx) {
          try {
            console.log(`[CORE] No docIdx, looking up "${docParam}" in vault "${vaultParam}"`);
            const vaultRes = await fetch(`/api/vaults/${vaultParam}`);
            if (vaultRes.ok) {
              const vaultData = await vaultRes.json();
              const items: { name: string }[] = vaultData.items ?? [];
              const idx = items.findIndex((item) => item.name === docParam);
              if (idx >= 0) {
                resolvedDocIdx = String(idx);
                console.log(`[CORE] Found "${docParam}" at index ${idx}`);
              } else {
                console.warn(`[CORE] "${docParam}" not found in vault "${vaultParam}"`);
              }
            }
          } catch (e) {
            console.warn("[CORE] Vault lookup failed:", e);
          }
        }

        if (resolvedDocIdx) {
          try {
            console.log(`[CORE] Fetching doc from /api/vaults/${vaultParam}/items/${resolvedDocIdx}`);
            const docRes = await fetch(`/api/vaults/${vaultParam}/items/${resolvedDocIdx}`);
            if (docRes.ok) {
              const docData = await docRes.json();
              if (docData.markdown) {
                console.log("[CORE] Got markdown content, converting to blocks...");
                contentBlocks = markdownToBlocks(docData.markdown);
              } else if (docData.content && Array.isArray(docData.content)) {
                console.log("[CORE] Got block content directly");
                contentBlocks = docData.content as Block[];
              }
              console.log("[CORE] Fetched", contentBlocks?.length ?? 0, "content blocks");
            } else {
              console.warn("[CORE] Doc fetch failed, status:", docRes.status);
            }
          } catch (e) {
            console.warn("[CORE] Failed to fetch doc content:", e);
          }
        }
      }

      // Cache key must match what vault upload uses: `${vaultId}/${fileName}`
      const cacheKey = vaultParam && docParam ? `${vaultParam}/${docParam}` : null;
      console.log("[CORE] cacheKey:", cacheKey);

      if (!contentBlocks || contentBlocks.length === 0) {
        console.log("[CORE] No doc content from API, using DEFAULT_CONTENT");
        contentBlocks = DEFAULT_CONTENT;
      }

      // 2) Check if we have a pre-cached result from the vault upload
      if (cacheKey) {
        const cached = getRedaction(cacheKey);
        if (cached) {
          console.log("[CORE] Found cached redaction promise, awaiting...");
          try {
            const result = await cached;
            if (!cancelled && result && result.redaction_manifest?.length > 0) {
              console.log("[CORE] Cache hit! Manifest has", result.redaction_manifest.length, "entries");
              const plainBlocks = contentBlocks.map(b => {
                if (b.type === "list") return { ...b, items: b.items.map(item => item.replace(/\{\{(.*?)\}\}/g, "$1")) };
                return { ...b, text: b.text.replace(/\{\{(.*?)\}\}/g, "$1") };
              }) as Block[];
              const markedBlocks = markBlocksWithManifest(plainBlocks, result.redaction_manifest);
              const absMap = manifestToAbstractions(result.redaction_manifest);
              console.log("[CORE] Built abstractions:", Object.keys(absMap).length, "entries");
              setDocContent(markedBlocks);
              setDocAbstractions(absMap);
              usedBackend = true;
            }
          } catch (e) {
            console.warn("[CORE] Cache await failed:", e);
          }
        }
      }

      // 3) If no cache, try calling the backend directly with the fetched content
      if (!usedBackend && !cancelled) {
        console.log("[CORE] No cache hit, trying direct backend call...");
        const rawText = blocksToPlainText(contentBlocks);
        console.log("[CORE] Sending", rawText.length, "chars to backend");

        const directKey = `direct-${resetKey}`;
        startRedaction(directKey, rawText);
        const directPromise = getRedaction(directKey);

        if (directPromise) {
          try {
            const result = await directPromise;
            if (!cancelled && result && result.redaction_manifest?.length > 0) {
              console.log("[CORE] Direct backend call succeeded! Manifest:", result.redaction_manifest.length, "entries");
              const plainBlocks = contentBlocks.map(b => {
                if (b.type === "list") return { ...b, items: b.items.map(item => item.replace(/\{\{(.*?)\}\}/g, "$1")) };
                return { ...b, text: b.text.replace(/\{\{(.*?)\}\}/g, "$1") };
              }) as Block[];
              const markedBlocks = markBlocksWithManifest(plainBlocks, result.redaction_manifest);
              const absMap = manifestToAbstractions(result.redaction_manifest);
              console.log("[CORE] Built abstractions:", Object.keys(absMap).length, "entries");
              setDocContent(markedBlocks);
              setDocAbstractions(absMap);
              usedBackend = true;
            }
          } catch (e) {
            console.warn("[CORE] Direct backend call failed:", e);
          }
        }
      }

      // 4) Fallback: show fetched content with default abstractions
      if (!usedBackend && !cancelled) {
        console.log("[CORE] Falling back to defaults");
        setDocContent(contentBlocks);
        setDocAbstractions(contentBlocks === DEFAULT_CONTENT ? DEFAULT_ABSTRACTIONS : {});
      }

      if (!cancelled) {
        const delay = usedBackend ? 1500 : 3000;
        console.log(`[CORE] Transitioning to scrambling in ${delay}ms (backend=${usedBackend})`);
        setTimeout(() => {
          if (!cancelled) {
            console.log("[CORE] Phase -> scrambling");
            setPhase("scrambling");
          }
        }, delay);
      }
    })();

    return () => { cancelled = true; };
  }, [phase, resetKey, searchParams, selectedVault]);

  // ── Phase timers (scrambling -> exposed -> settled) ─────────────────────

  useEffect(() => {
    if (phase !== "scrambling") return;
    console.log("[CORE] Phase: scrambling, will transition to exposed in 7s");
    const timer = setTimeout(() => {
      console.log("[CORE] Phase -> exposed");
      setPhase("exposed");
    }, 7000);
    return () => clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "exposed") return;
    console.log("[CORE] Phase: exposed, will transition to settled in 5s");
    const timer = setTimeout(() => {
      console.log("[CORE] Phase -> settled");
      setPhase("settled");
    }, 5000);
    return () => clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "settled") return;
    console.log("[CORE] Phase: settled, dissolving devil");
    setDevilDissolving(true);
    const t = setTimeout(() => {
      setDevilDissolving(false);
      setDevilDead(true);
    }, 2200);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase !== "scrambling") {
      setCarouselIdx(0);
      return;
    }
    const interval = setInterval(() => {
      setCarouselIdx((prev) => (prev === 0 ? 1 : 0));
    }, 3000);
    return () => clearInterval(interval);
  }, [phase]);

  // ── Loading animation slides ────────────────────────────────────────────

  useEffect(() => {
    if (phase !== "loading") {
      setLoadSlide(0);
      setLoadFilled(0);
      return;
    }
    if (loadSlide === 0) {
      const t = setTimeout(() => {
        setLoadFilled(0);
        setLoadSlide(1);
      }, 3000);
      return () => clearTimeout(t);
    }
    if (loadSlide === 1) {
      const id = setInterval(() => {
        setLoadFilled((prev) => {
          if (prev >= UPLOAD_SEGMENTS) {
            clearInterval(id);
            return prev;
          }
          return prev + 1;
        });
      }, UPLOAD_FILL_MS);
      return () => clearInterval(id);
    }
  }, [phase, loadSlide]);

  useEffect(() => {
    if (phase === "loading" && loadSlide === 1 && loadFilled >= UPLOAD_SEGMENTS) {
      const t = setTimeout(() => setLoadSlide(0), 600);
      return () => clearTimeout(t);
    }
  }, [phase, loadSlide, loadFilled]);

  // ── Handlers ────────────────────────────────────────────────────────────

  const handleReset = useCallback(() => {
    console.log("[CORE] Reset triggered");
    setSelectedVault({ id: "example", name: "NEXACORP", code: 4071, itemCount: 23 });
    setPhase("loading");
    setLoadSlide(0);
    setLoadFilled(0);
    setDevilDead(false);
    setDevilDissolving(false);
    setTerminateKilled(false);
    setPostSecureTerminate(false);
    setResetKey((k) => k + 1);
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
    console.log("[CORE] Vault selected:", vault.name);
    setSelectedVault(vault);
    setIsOpen(false);
    setIsHovering(false);
    setPhase("loading");
    setLoadSlide(0);
    setLoadFilled(0);
    setDevilDead(false);
    setDevilDissolving(false);
    setTerminateKilled(false);
    setPostSecureTerminate(false);
    setResetKey((k) => k + 1);
  }, []);

  const handleTerminate = useCallback(() => {
    console.log("[CORE] Terminate triggered");
    const wasSecure = devilDead;
    if (wasSecure) {
      setPostSecureTerminate(true);
    }
    setSelectedVault(null);
    setTerminateHover(false);
    setTerminateFlash(true);
    setDevilDissolving(true);
    glitch.startGlitch();
    setTimeout(() => glitch.stopGlitch(), 600);
    setTimeout(() => setTerminateFlash(false), 1000);
    setTimeout(() => {
      setDevilDissolving(false);
      if (!wasSecure) {
        setDevilDead(true);
        setTerminateKilled(true);
      }
    }, 2200);
  }, [glitch, devilDead]);

  const downloadRedacted = useCallback(() => {
    const replaceScrambles = (text: string): string =>
      text.replace(/\{\{(.*?)\}\}/g, (_, phrase) => docAbstractions[phrase] ?? phrase);

    const lines: string[] = [];
    for (const block of docContent) {
      switch (block.type) {
        case "title":
          lines.push(`# ${replaceScrambles(block.text)}`, "");
          break;
        case "h2":
          lines.push(`## ${replaceScrambles(block.text)}`, "");
          break;
        case "h3":
          lines.push(`### ${replaceScrambles(block.text)}`, "");
          break;
        case "p":
          lines.push(replaceScrambles(block.text), "");
          break;
        case "list":
          for (const item of block.items) {
            lines.push(`- ${replaceScrambles(item)}`);
          }
          lines.push("");
          break;
      }
    }

    const blob = new Blob([lines.join("\n")], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const docParam = searchParams.get("doc");
    const baseName = docParam ? docParam.replace(/\.md$/i, "") : "document";
    a.href = url;
    a.download = `protected_${baseName}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [docContent, docAbstractions, searchParams]);

  useEffect(() => {
    if (!saving) return;
    setSavePhase(0);
    const t0 = setTimeout(() => downloadRedacted(), 2000);
    const t1 = setTimeout(() => setSavePhase(1), 2200);
    const t2 = setTimeout(() => setSavePhase(2), 3600);
    const t3 = setTimeout(() => {
      setSaving(false);
      setSavePhase(0);
    }, 5500);
    return () => {
      clearTimeout(t0);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [saving, downloadRedacted]);

  // ── Render ──────────────────────────────────────────────────────────────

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

      {/* Top trapezoid + revealed panel */}
      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center"
        ref={trapRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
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
                  router.push(`/vault/${vault.id}`);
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
            {active ? "Terminate" : "Select Source"}
          </span>
        </div>
      </div>

      {/* Connection curves */}
      {active && (
        <div
          className="absolute pointer-events-none"
          style={{ top: 48, left: 32, right: 32, height: CONN_H, zIndex: 35 }}
        >
          <svg
            className="absolute inset-0"
            width="100%"
            height="100%"
            viewBox={`0 0 ${CONN_VW} ${CONN_H}`}
            preserveAspectRatio="none"
          >
            {CONN_LINKS.map((c, i) => (
              <path
                key={`conn-${i}`}
                d={buildConnPath(c.src, c.dx)}
                fill="none"
                stroke="rgb(140,140,140)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
                style={{
                  opacity: breathing.has(i) ? 0.55 : 0.3,
                  transition: "opacity 1.5s ease-in-out",
                }}
              />
            ))}
          </svg>
          {CONN_SRC.map((x, i) => (
            <div
              key={`cs-${i}`}
              className="absolute"
              style={{
                left: `${(x / CONN_VW) * 100}%`,
                top: 0,
                width: 4,
                height: 4,
                marginLeft: -2,
                backgroundColor: "rgba(120,120,120,0.4)",
              }}
            />
          ))}
          {CONN_DST_L.map((x, i) => (
            <div
              key={`cl-${i}`}
              className="absolute"
              style={{
                left: `${(x / CONN_VW) * 100}%`,
                bottom: 2,
                width: 4,
                height: 4,
                marginLeft: -2,
                backgroundColor: "rgba(120,120,120,0.4)",
              }}
            />
          ))}
          {CONN_DST_R.map((x, i) => (
            <div
              key={`cr-${i}`}
              className="absolute"
              style={{
                left: `${(x / CONN_VW) * 100}%`,
                bottom: 2,
                width: 4,
                height: 4,
                marginLeft: -2,
                backgroundColor: "rgba(120,120,120,0.4)",
              }}
            />
          ))}
        </div>
      )}

      {/* Page body */}
      <div className="flex-1 min-h-0 flex flex-col gap-4 px-8 py-6 pt-16 pb-6">
        <div className="flex-1 min-h-0 flex gap-4">
          {/* Left column — 60% */}
          <div className="flex flex-col" style={{ width: "60%" }}>
          <div
            ref={glitch.ref}
            className="rounded-lg border border-neutral-600 overflow-visible relative transition-colors duration-500 flex-1 min-h-0"
            style={{
              backgroundColor: !active ? "rgb(25, 5, 5)" : "rgb(48, 48, 48)",
              animation: terminateFlash ? "terminateShake 0.6s ease-in-out" : "none",
            }}
          >
            <div
              className="absolute inset-0 z-20 pointer-events-none transition-opacity duration-200 rounded-lg"
              style={{
                backgroundColor: "rgb(220, 40, 40)",
                opacity: terminateFlash ? 0.25 : 0,
              }}
            />

            {/* Secrets Exposed card — only when NOT active */}
            <div
              className="absolute inset-0 transition-opacity duration-500"
              style={{ opacity: !active ? 1 : 0, pointerEvents: !active ? "auto" : "none" }}
            >
              <div className="absolute inset-0 transition-opacity duration-500" style={{ opacity: 1 }}>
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
              <div className="absolute inset-0 z-10 flex items-center justify-center px-8">
                <div className="flex gap-6 max-w-lg w-full items-end">
                  <div className="shrink-0 relative" style={{ width: 120, height: 196 }}>
                    <svg className="w-full h-full" viewBox="90 70 220 260" fill="rgba(180, 30, 30, 0.25)" preserveAspectRatio="xMidYMax meet">
                      <path d="M166 71.764c-.943.134-3.771.513-6.286.842-18.38 2.406-33.052 11.131-45.923 27.309-15.004 18.86-20.27 34.381-20.287 59.799-.015 22.088 2.021 29.262 13.543 47.715 21.987 35.213 22.574 58.624 2.544 101.428-5.398 11.536-8.417 18.732-8.084 19.27.151.244 25.058.444 55.349.444h55.074l.376-2.714c2.028-14.618 5.851-23.858 12.785-30.901 5.013-5.091 7.899-5.535 24.407-3.752 27.238 2.943 33.735-.214 34.819-16.918.501-7.723.648-8.191 3.675-11.65 3.9-4.456 4.506-6.695 2.853-10.538l-1.275-2.963 1.501-1.181c4.053-3.188 4.901-6.694 3.184-13.168-1.141-4.304-.585-5.265 4.611-7.968 10.62-5.525 10.536-7.647-.946-23.987-11.658-16.59-12.887-19.972-11.02-30.318 2.351-13.033 1.757-21.777-2.622-38.587-9.223-35.401-34.106-53.193-85.421-61.073-5.717-.878-28.929-1.647-32.857-1.089" />
                    </svg>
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
                  <div className="flex-1 flex flex-col gap-2">
                    <div className="flex items-center">
                      <div className="flex-1 px-4 py-2" style={{ backgroundColor: "rgba(180, 30, 30, 0.25)" }}>
                        <span className="text-[10px] tracking-[0.2em] font-mono uppercase" style={{ color: "rgb(220, 60, 60)" }}>
                          {postSecureTerminate ? "Environment Unsecured" : "Data Unscrambled"}
                        </span>
                      </div>
                      <div className="w-fit flex items-center gap-1.5 px-4">
                        <BlackwallLogo size={12} fill="rgb(220, 60, 60)" />
                        <span className="text-[9px] tracking-[0.15em] font-mono uppercase" style={{ color: "rgb(220, 60, 60)" }}>
                          Blackwall
                        </span>
                      </div>
                    </div>
                    <div
                      className="flex flex-col gap-1 px-4 py-4 border"
                      style={{ borderColor: "rgba(220, 60, 60, 0.2)" }}
                    >
                      <h2 className="text-3xl font-unique tracking-wide" style={{ color: "rgb(200, 50, 50)" }}>
                        {postSecureTerminate ? "Environment Killed" : "Secrets Exposed"}
                      </h2>
                      <span className="text-[9px] tracking-[0.15em] font-mono uppercase" style={{ color: "rgba(200, 50, 50, 0.5)" }}>
                        Warning: Critical data exposure detected
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Scramble document — only when active */}
            <div
              className="absolute inset-0 z-10 overflow-hidden rounded-lg transition-opacity duration-500"
              style={{ opacity: active ? 1 : 0, pointerEvents: active ? "auto" : "none" }}
            >
              <div
                className="w-full h-full overflow-y-auto scrollbar-hide"
                style={{ paddingTop: "4.5rem", paddingLeft: "10rem", paddingRight: "10rem" }}
              >
                {docContent.map((block, i) =>
                  renderBlock(block, i, resetKey, phase === "scrambling" || phase === "exposed" || phase === "settled", docAbstractions, phase === "exposed", phase === "settled")
                )}
              </div>
              {phase === "loading" && (
                <div className="absolute inset-0 z-30 rounded-lg overflow-hidden">
                  <div
                    className="absolute inset-0"
                    style={{
                      backdropFilter: "blur(20px)",
                      WebkitBackdropFilter: "blur(20px)",
                      backgroundColor: "rgba(0, 0, 0, 0.15)",
                    }}
                  />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="bg-white/5 backdrop-blur-sm rounded-lg border border-white/10 flex flex-col items-center gap-6" style={{ paddingTop: "4.5rem", paddingBottom: "3rem", paddingLeft: "5rem", paddingRight: "5rem" }}>
                      <svg width={80} height={80 * (100 / 120)} viewBox="0 0 120 100" xmlns="http://www.w3.org/2000/svg">
                        {[
                          { x: 50, y: 0, w: 50, h: 12 },
                          { x: 0, y: 12, w: 50, h: 20 },
                          { x: 50, y: 32, w: 50, h: 28 },
                          { x: 0, y: 60, w: 50, h: 40 },
                        ].map((r, i) => (
                          <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill="rgb(163, 163, 163)" style={{ transformOrigin: `${r.x}px ${r.y + r.h / 2}px`, transform: "scaleX(0)", animation: `logoBarFill 0.5s ease-out ${i * 0.6}s forwards` }} />
                        ))}
                      </svg>
                      <div className="flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-neutral-400" style={{ animation: "loadBlink 1.2s ease-in-out infinite" }} />
                        <span className="text-neutral-500 text-xs font-mono tracking-wider">
                          document.link establishing
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
          {/* System.View expand panel */}
          <div
            className="shrink-0 flex flex-col items-center transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] relative mt-3"
            style={{
              height: analyzeOpen ? 150 : 0,
              opacity: analyzeOpen ? 1 : 0,
              transform: analyzeOpen ? "translateY(0)" : "translateY(40px)",
              overflow: analyzeOpen ? "visible" : "hidden",
              zIndex: analyzeOpen ? 45 : undefined,
            }}
          >
            <EmissionPanel onReset={handleReset} />
            <div onClick={() => setAnalyzeOpen(false)} onMouseEnter={() => setCollapseHover(true)} onMouseLeave={() => setCollapseHover(false)} className="relative flex items-center justify-center select-none cursor-pointer shrink-0" style={{ width: 240, height: 24, marginTop: -1 }}>
              <div className="absolute inset-0 transition-all duration-300" style={{ clipPath: "polygon(0% 0%, 100% 0%, 92% 100%, 8% 100%)", background: collapseHover ? "rgb(245, 245, 245)" : "rgb(115, 115, 115)" }} />
              <div className="absolute transition-all duration-300" style={{ top: 0, left: 1, right: 1, bottom: 1, clipPath: "polygon(0% 0%, 100% 0%, 92% 100%, 8% 100%)", background: collapseHover ? "rgb(255, 255, 255)" : "rgb(48, 48, 48)" }} />
              <span className="relative z-10 text-[9px] tracking-[0.2em] font-mono uppercase transition-colors duration-300" style={{ color: collapseHover ? "rgb(23, 23, 23)" : "rgb(163, 163, 163)" }}>Collapse</span>
            </div>
          </div>
          </div>
          {/* Right column — 40% */}
          <div className="flex flex-col" style={{ width: "40%" }}>
          <div className="rounded-lg border border-neutral-600 flex flex-col overflow-hidden flex-1 min-h-0" style={{ backgroundColor: "rgb(48, 48, 48)" }}>
            <div className="flex-1 flex items-center justify-center min-h-0">
              <AnimatePresence mode="wait">
                {!devilDead ? (
                  <motion.div key="devil" initial={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                    <DevilHead dissolving={devilDissolving} laughing={phase === "scrambling" && carouselIdx === 1} />
                  </motion.div>
                ) : terminateKilled ? (
                  <motion.div key="slayed" className="flex flex-col items-center gap-3" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: "easeOut" }}>
                    <span className="text-neutral-100 tracking-[0.25em] uppercase" style={{ fontFamily: "var(--font-unique)", fontSize: "2.4rem" }}>
                      Daemon Slayed
                    </span>
                  </motion.div>
                ) : postSecureTerminate ? (
                  <motion.div key="datawipe" className="flex flex-col items-center gap-3" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: "easeOut" }}>
                    <span className="text-neutral-100 tracking-[0.25em] uppercase" style={{ fontFamily: "var(--font-unique)", fontSize: "2.4rem" }}>
                      Data.Wipe
                    </span>
                  </motion.div>
                ) : (
                  <motion.div key="secure" className="flex flex-col items-center gap-5" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: "easeOut" }}>
                    <span className="text-neutral-100 tracking-[0.25em] uppercase" style={{ fontFamily: "var(--font-unique)", fontSize: "2.4rem" }}>
                      Secure
                    </span>
                    <div className="flex shadow-2xl cursor-pointer" onClick={() => setSaving(true)}>
                      <div className="bg-white flex flex-col justify-between p-4" style={{ width: 140, height: 90 }}>
                        <span className="text-[7px] tracking-[0.2em] text-neutral-400 font-mono uppercase">INSTA_00_STG01-1</span>
                        <span className="text-2xl font-medium text-neutral-900 leading-tight">Save</span>
                      </div>
                      <div className="bg-white flex flex-col justify-between p-4 border-l border-neutral-200" style={{ width: 100, height: 90 }}>
                        <span className="text-[7px] tracking-[0.2em] text-neutral-400 font-mono">SGQA_RF_00</span>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/download--01.svg" alt="" className="w-12 h-12 self-center" style={{ marginTop: 10 }} />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            {active && (
              <div className="shrink-0 border-t border-neutral-600/50 h-10 relative overflow-hidden">
                <AnimatePresence mode="wait">
                  {phase === "loading" && loadSlide === 0 && (
                    <motion.div key="load-await" className="absolute inset-0 flex items-center px-5 gap-2.5" initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.25, ease: "easeInOut" }}>
                      <div className="flex space-x-1 items-center">
                        {[0, 1, 2].map((i) => (
                          <motion.div key={i} className="bg-neutral-400 rounded-full h-1.5 w-1.5" animate={{ y: [0, -1, 0], opacity: [0.35, 0.7, 0.35] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut", delay: i * 0.22 }} />
                        ))}
                      </div>
                      <span className="text-[10px] tracking-[0.15em] font-mono uppercase text-neutral-500">Awaiting Scrambled Doc</span>
                    </motion.div>
                  )}
                  {phase === "loading" && loadSlide === 1 && (
                    <motion.div key="load-upload" className="absolute inset-0 flex items-center px-5 gap-2" initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.25, ease: "easeInOut" }}>
                      <motion.div className="bg-neutral-400 rounded-full h-1.5 w-1.5 shrink-0" animate={{ opacity: [0.35, 0.7, 0.35] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }} />
                      <span className="text-[10px] font-mono text-neutral-300 shrink-0">Biopsy.md</span>
                      <span className="text-[10px] font-mono text-neutral-500 tracking-tight shrink-0">
                        [{Array.from({ length: UPLOAD_SEGMENTS }, (_, i) => (i < loadFilled ? "⣿" : "⣀")).join("")}]
                      </span>
                      <span className="text-[10px] font-mono text-neutral-400 shrink-0">
                        {Math.min((loadFilled / UPLOAD_SEGMENTS) * UPLOAD_TOTAL_MB, UPLOAD_TOTAL_MB).toFixed(2)}MB / {UPLOAD_TOTAL_MB}MB Uploading
                      </span>
                    </motion.div>
                  )}
                  {phase === "scrambling" && carouselIdx === 0 && (
                    <motion.div key="scr-await" className="absolute inset-0 flex items-center px-5 gap-2.5" initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.25, ease: "easeInOut" }}>
                      <div className="flex space-x-1 items-center">
                        {[0, 1, 2].map((i) => (
                          <motion.div key={i} className="bg-neutral-400 rounded-full h-1.5 w-1.5" animate={{ y: [0, -1, 0], opacity: [0.35, 0.7, 0.35] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut", delay: i * 0.22 }} />
                        ))}
                      </div>
                      <span className="text-[10px] tracking-[0.15em] font-mono uppercase text-neutral-500">Awaiting Scrambled Doc</span>
                    </motion.div>
                  )}
                  {phase === "scrambling" && carouselIdx === 1 && (
                    <motion.div key="scr-taunt" className="absolute inset-0 flex items-center px-5 gap-2.5" initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.25, ease: "easeInOut" }}>
                      <div className="flex space-x-1 items-center">
                        {[0, 1, 2].map((i) => (
                          <motion.div key={i} className="bg-neutral-400 rounded-full h-1.5 w-1.5" animate={{ y: [0, -1, 0], opacity: [0.35, 0.7, 0.35] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut", delay: i * 0.22 }} />
                        ))}
                      </div>
                      <span className="text-[10px] tracking-[0.15em] font-mono uppercase text-neutral-400">You&apos;re Toast</span>
                    </motion.div>
                  )}
                  {phase === "exposed" && (
                    <motion.div key="unscrambling" className="absolute inset-0 flex items-center px-5 gap-2.5" initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.25, ease: "easeInOut" }}>
                      <div className="flex space-x-1 items-center">
                        {[0, 1, 2].map((i) => (
                          <motion.div key={i} className="rounded-full h-1.5 w-1.5" style={{ backgroundColor: "rgb(163, 230, 53)" }} animate={{ y: [0, -1, 0], opacity: [0.35, 0.7, 0.35] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut", delay: i * 0.22 }} />
                        ))}
                      </div>
                      <span className="text-[10px] tracking-[0.15em] font-mono uppercase" style={{ color: "rgb(163, 230, 53)" }}>Unscrambling</span>
                    </motion.div>
                  )}
                  {phase === "settled" && (
                    <motion.div key="failed" className="absolute inset-0 flex items-center px-5 gap-2.5" initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.25, ease: "easeInOut" }}>
                      <div className="w-1.5 h-1.5 rounded-full bg-neutral-300" />
                      <span className="text-[10px] tracking-[0.15em] font-mono uppercase text-neutral-300">Couldn&apos;t Unscramble</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>
          {/* Connection.Check expand panel */}
          <ConnectionCheck open={connOpen} onCollapse={() => setConnOpen(false)} />
          </div>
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
          @keyframes logoBarFill {
            from { transform: scaleX(0); }
            to { transform: scaleX(1); }
          }
          @keyframes loadBlink {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.15; }
          }
          @keyframes devilJawScream {
            0% { transform: translateY(0); }
            40% { transform: translateY(18px); }
            100% { transform: translateY(24px); }
          }
          @keyframes devilDissolve {
            0% { opacity: 1; }
            50% { opacity: 0.5; transform: translateY(-30px); }
            100% { opacity: 0; transform: translateY(-60px); }
          }
          @keyframes devilLaugh {
            0% { transform: translateY(0); }
            12% { transform: translateY(8px); }
            24% { transform: translateY(1px); }
            36% { transform: translateY(11px); }
            48% { transform: translateY(2px); }
            60% { transform: translateY(7px); }
            72% { transform: translateY(1px); }
            84% { transform: translateY(4px); }
            100% { transform: translateY(0); }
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
          @keyframes runwayBlink {
            0%, 100% { opacity: 0.12; }
            20% { opacity: 0.9; }
            40% { opacity: 0.12; }
          }
        `}</style>
      </div>

      {/* System.View trapezoid */}
      {!analyzeOpen && (
        <div
          className="absolute bottom-0 z-40 flex flex-col items-center"
          style={{ left: "calc(32px + (100% - 64px - 16px) * 0.3)", transform: "translateX(-50%)" }}
          onMouseEnter={() => setAnalyzeHover(true)}
          onMouseLeave={() => setAnalyzeHover(false)}
        >
          <div
            onClick={() => { setAnalyzeOpen(true); setAnalyzeHover(false); }}
            className="relative flex items-center justify-center select-none cursor-pointer"
            style={{ width: 240, height: 32 }}
          >
            <div className="absolute inset-0 transition-all duration-300" style={{ clipPath: "polygon(8% 0%, 92% 0%, 100% 100%, 0% 100%)", background: analyzeHover ? "rgb(245, 245, 245)" : "rgb(115, 115, 115)" }} />
            <div className="absolute transition-all duration-300" style={{ top: 1, left: 1, right: 1, bottom: 0, clipPath: "polygon(8% 0%, 92% 0%, 100% 100%, 0% 100%)", background: analyzeHover ? "rgb(255, 255, 255)" : "rgb(38, 38, 38)" }} />
            <span className="relative z-10 text-[10px] tracking-[0.2em] font-mono uppercase transition-colors duration-300" style={{ color: analyzeHover ? "rgb(23, 23, 23)" : "rgb(163, 163, 163)" }}>System.View</span>
          </div>
          <div className="overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]" style={{ width: 240, maxHeight: analyzeHover ? 10 : 0, opacity: analyzeHover ? 1 : 0 }}>
            <div className="bg-white h-2.5 w-full" />
          </div>
        </div>
      )}

      {/* Connection.Check trapezoid */}
      {!connOpen && (
        <div
          className="absolute bottom-0 z-40 flex flex-col items-center"
          style={{ right: "calc(32px + (100% - 64px - 16px) * 0.2)", transform: "translateX(50%)" }}
          onMouseEnter={() => setConnHover(true)}
          onMouseLeave={() => setConnHover(false)}
        >
          <div
            onClick={() => { setConnOpen(true); setConnHover(false); }}
            className="relative flex items-center justify-center select-none cursor-pointer"
            style={{ width: 200, height: 32 }}
          >
            <div className="absolute inset-0 transition-all duration-300" style={{ clipPath: "polygon(8% 0%, 92% 0%, 100% 100%, 0% 100%)", background: connHover ? "rgb(245, 245, 245)" : "rgb(115, 115, 115)" }} />
            <div className="absolute transition-all duration-300" style={{ top: 1, left: 1, right: 1, bottom: 0, clipPath: "polygon(8% 0%, 92% 0%, 100% 100%, 0% 100%)", background: connHover ? "rgb(255, 255, 255)" : "rgb(38, 38, 38)" }} />
            <span className="relative z-10 text-[10px] tracking-[0.2em] font-mono uppercase transition-colors duration-300" style={{ color: connHover ? "rgb(23, 23, 23)" : "rgb(163, 163, 163)" }}>Connection.Check</span>
          </div>
          <div className="overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]" style={{ width: 200, maxHeight: connHover ? 10 : 0, opacity: connHover ? 1 : 0 }}>
            <div className="bg-white h-2.5 w-full" />
          </div>
        </div>
      )}

      {saving && (
        <>
          <style>{`
            @keyframes saveParticle {
              0% { transform: translateX(0); opacity: 0; }
              8% { opacity: 1; }
              85% { opacity: 1; }
              100% { transform: translateX(160px); opacity: 0; }
            }
            @keyframes saveDot {
              0%, 20% { opacity: 0; }
              40%, 60% { opacity: 1; }
              80%, 100% { opacity: 0; }
            }
            @keyframes saveFadeIn {
              from { opacity: 0; transform: translateY(6px); }
              to { opacity: 1; transform: translateY(0); }
            }
          `}</style>
          <div className="fixed inset-0 z-50 bg-neutral-950 flex flex-col items-center justify-center gap-10">
            <div className="text-lime-400 text-[11px] font-mono tracking-[0.25em] uppercase">
              Downloading
              <span style={{ animation: "saveDot 1.4s ease-in-out infinite 0s" }}>.</span>
              <span style={{ animation: "saveDot 1.4s ease-in-out infinite 0.25s" }}>.</span>
              <span style={{ animation: "saveDot 1.4s ease-in-out infinite 0.5s" }}>.</span>
            </div>
            <div className="flex items-center gap-10">
              <svg viewBox="0 0 40 80" width="48" height="96">
                <circle cx="20" cy="12" r="8" fill="none" stroke="rgb(163,230,53)" strokeWidth="1" />
                <rect x="10" y="24" width="20" height="24" rx="2" fill="none" stroke="rgb(163,230,53)" strokeWidth="1" />
                <rect x="12" y="52" width="6" height="20" rx="2" fill="none" stroke="rgb(163,230,53)" strokeWidth="1" />
                <rect x="22" y="52" width="6" height="20" rx="2" fill="none" stroke="rgb(163,230,53)" strokeWidth="1" />
              </svg>
              <div className="relative" style={{ width: 160, height: 6 }}>
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="absolute top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-lime-400" style={{ left: 0, animation: `saveParticle 1.6s linear infinite ${i * 0.26}s` }} />
                ))}
              </div>
              <svg viewBox="0 0 40 80" width="48" height="96">
                <circle cx="20" cy="12" r="8" fill="rgb(163,230,53)" />
                <rect x="10" y="24" width="20" height="24" rx="2" fill="rgb(163,230,53)" />
                <rect x="12" y="52" width="6" height="20" rx="2" fill="rgb(163,230,53)" />
                <rect x="22" y="52" width="6" height="20" rx="2" fill="rgb(163,230,53)" />
              </svg>
            </div>
            <div className="text-center space-y-2 h-12">
              {savePhase >= 1 && (
                <p className="text-lime-400 text-[11px] font-mono tracking-[0.2em] uppercase" style={{ animation: "saveFadeIn 400ms ease-out" }}>
                  Secure File Saved
                </p>
              )}
              {savePhase >= 2 && (
                <p className="text-neutral-500 text-[11px] font-mono tracking-[0.15em]" style={{ animation: "saveFadeIn 400ms ease-out" }}>
                  Maximised context minimised risk
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

const CorePageWrapper = () => (
  <Suspense fallback={<div className="w-screen h-screen bg-neutral-800" />}>
    <CorePage />
  </Suspense>
);

export default CorePageWrapper;
