"use client";

import React, { useState, useRef, useCallback, useEffect, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { useBreadcrumb } from "@/lib/vaultBreadcrumb";
import ConfirmDialog from "@/components/ConfirmDialog";
import { parseText, markSubstitutions } from "@/lib/scrambleParser";

type Block =
  | { type: "title"; text: string }
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "p"; text: string }
  | { type: "list"; items: string[] };

interface ManifestEntry {
  original: string;
  redacted: string;
  category: string;
}

interface DocItem {
  name: string;
  category: string;
  code: number;
  status: string;
  redactedText?: string;
  redactionManifest?: ManifestEntry[];
}

type ScramblePhase = "idle" | "scrambling" | "exposed" | "settled";

const BAR_WIDTH: Record<Block["type"], number> = {
  title: 36, h2: 28, h3: 20, p: 14, list: 14,
};

const BAR_DIM = "bg-neutral-600";

const LABEL_SIZE: Record<Block["type"], string> = {
  title: "text-[11px] text-neutral-100 font-medium",
  h2: "text-[10px] text-neutral-200",
  h3: "text-[9px] text-neutral-300 pl-2",
  p: "text-[9px] text-neutral-500 pl-4",
  list: "text-[9px] text-neutral-500 pl-4",
};

function getBarLabel(block: Block): string {
  switch (block.type) {
    case "title": return block.text;
    case "h2": return block.text;
    case "h3": return block.text;
    case "p": return block.text.length > 50 ? block.text.slice(0, 50) + "\u2026" : block.text;
    case "list": return `List (${block.items.length} items)`;
  }
}

const STATUS_LABEL: Record<string, string> = {
  secured: "Secured",
  unsecured: "Unsecured",
  compromised: "Unscrambled",
  new: "New Upload",
};

function renderScrambleBlock(
  block: Block,
  i: number,
  resetKey: number,
  scrambleActive: boolean,
  abstractions: Record<string, string>,
  exposed?: boolean,
  settled?: boolean
) {
  switch (block.type) {
    case "title":
      return (
        <h1 key={i} className="text-[2.25rem] leading-tight font-bold text-neutral-100 mb-6">
          {parseText(block.text, `t${i}`, resetKey, scrambleActive, abstractions, exposed, settled)}
        </h1>
      );
    case "h2":
      return (
        <h2 key={i} className="text-2xl font-semibold text-neutral-100 mt-10 mb-3">
          {parseText(block.text, `h2${i}`, resetKey, scrambleActive, abstractions, exposed, settled)}
        </h2>
      );
    case "h3":
      return (
        <h3 key={i} className="text-lg font-semibold text-neutral-200 mt-7 mb-2">
          {parseText(block.text, `h3${i}`, resetKey, scrambleActive, abstractions, exposed, settled)}
        </h3>
      );
    case "p":
      return (
        <p key={i} className="text-[0.95rem] leading-relaxed text-neutral-400 mb-4">
          {parseText(block.text, `p${i}`, resetKey, scrambleActive, abstractions, exposed, settled)}
        </p>
      );
    case "list":
      return (
        <ul key={i} className="list-disc pl-6 mb-4 space-y-2">
          {block.items.map((item, j) => (
            <li key={j} className="text-[0.95rem] leading-relaxed text-neutral-400">
              {parseText(item, `l${i}-${j}`, resetKey, scrambleActive, abstractions, exposed, settled)}
            </li>
          ))}
        </ul>
      );
  }
}

function renderStaticBlock(
  block: Block,
  i: number,
  refs: React.MutableRefObject<Record<number, HTMLElement | null>>
) {
  const refCb = (el: HTMLElement | null) => { refs.current[i] = el; };

  switch (block.type) {
    case "title":
      return (
        <h1 key={i} ref={refCb} data-block-idx={i} className="text-[2.25rem] leading-tight font-bold text-neutral-50 mb-6">
          {block.text}
        </h1>
      );
    case "h2":
      return (
        <h2 key={i} ref={refCb} data-block-idx={i} className="text-2xl font-semibold text-neutral-50 mt-10 mb-3">
          {block.text}
        </h2>
      );
    case "h3":
      return (
        <h3 key={i} ref={refCb} data-block-idx={i} className="text-lg font-semibold text-neutral-200 mt-7 mb-2">
          {block.text}
        </h3>
      );
    case "p":
      return (
        <p key={i} ref={refCb} data-block-idx={i} className="text-[0.95rem] leading-relaxed text-neutral-400 mb-4">
          {block.text}
        </p>
      );
    case "list":
      return (
        <ul key={i} ref={refCb} data-block-idx={i} className="list-disc pl-6 mb-4 space-y-2">
          {block.items.map((item, j) => (
            <li key={j} className="text-[0.95rem] leading-relaxed text-neutral-400">
              {item}
            </li>
          ))}
        </ul>
      );
  }
}

const DocViewerPage = () => {
  const { id, docId } = useParams<{ id: string; docId: string }>();
  const router = useRouter();
  const { setSegment, setAction } = useBreadcrumb();

  const [content, setContent] = useState<Block[]>([]);
  const [rawMarkdown, setRawMarkdown] = useState<string | null>(null);
  const [item, setItem] = useState<DocItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [cardHovered, setCardHovered] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const blockRefs = useRef<Record<number, HTMLElement | null>>({});
  const scrollRef = useRef<HTMLDivElement>(null);

  const [phase, setPhase] = useState<ScramblePhase>("idle");
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    fetch(`/api/vaults/${id}`)
      .then((r) => r.json())
      .then((vault) => {
        setSegment({
          vaultId: id,
          vaultName: vault.name,
          docName: vault.items?.[Number(docId)]?.name ?? `Document ${docId}`,
        });
      });
  }, [id, docId, setSegment]);

  useEffect(() => {
    setAction(
      <button
        onClick={() => setConfirmOpen(true)}
        className="flex items-center gap-2 px-4 py-1.5 bg-neutral-900 border border-amber-500/40 text-amber-400 text-xs font-mono tracking-[0.15em] uppercase cursor-pointer hover:border-amber-400 hover:text-amber-300 transition-colors"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        DELETE
      </button>
    );
    return () => setAction(null);
  }, [setAction]);

  useEffect(() => {
    fetch(`/api/vaults/${id}/items/${docId}`)
      .then((r) => r.json())
      .then((data) => {
        setItem(data.item);
        if (data.markdown) {
          setRawMarkdown(data.markdown);
          setContent([]);
        } else {
          setRawMarkdown(null);
          setContent(data.content ?? []);
        }
        setLoading(false);
      });
  }, [id, docId]);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;

    const updateActive = () => {
      const top = container.scrollTop;
      let closest = 0;
      let closestDist = Infinity;
      for (const [key, el] of Object.entries(blockRefs.current)) {
        if (!el) continue;
        const dist = Math.abs(el.offsetTop - top);
        if (dist < closestDist) {
          closestDist = dist;
          closest = Number(key);
        }
      }
      setActiveIdx(closest);
    };

    updateActive();
    container.addEventListener("scroll", updateActive, { passive: true });
    return () => container.removeEventListener("scroll", updateActive);
  }, [content]);

  const handleBarClick = useCallback((idx: number) => {
    const el = blockRefs.current[idx];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const isMarkdown = rawMarkdown !== null;
  const hasManifest = (item?.redactionManifest?.length ?? 0) > 0;

  const abstractions = useMemo<Record<string, string>>(() => {
    if (!item?.redactionManifest) return {};
    const map: Record<string, string> = {};
    for (const entry of item.redactionManifest) {
      if (entry.original) map[entry.original] = entry.redacted;
    }
    return map;
  }, [item?.redactionManifest]);

  const markedContent = useMemo<Block[]>(() => {
    if (!hasManifest || content.length === 0 || !item?.redactionManifest) return content;
    return content.map((block) => {
      if (block.type === "list") {
        return {
          ...block,
          items: block.items.map((t) => markSubstitutions(t, item.redactionManifest!)),
        };
      }
      return { ...block, text: markSubstitutions(block.text, item.redactionManifest!) };
    }) as Block[];
  }, [content, hasManifest, item?.redactionManifest]);

  const markedMarkdown = useMemo<string | null>(() => {
    if (!isMarkdown || !rawMarkdown || !hasManifest || !item?.redactionManifest) return rawMarkdown;
    return markSubstitutions(rawMarkdown, item.redactionManifest);
  }, [rawMarkdown, isMarkdown, hasManifest, item?.redactionManifest]);

  // Phase transitions for scramble animation
  useEffect(() => {
    if (phase !== "scrambling") return;
    const timer = setTimeout(() => setPhase("exposed"), 7000);
    return () => clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "exposed") return;
    const timer = setTimeout(() => setPhase("settled"), 5000);
    return () => clearTimeout(timer);
  }, [phase]);

  // After animation settles, PATCH the item status to "secured"
  useEffect(() => {
    if (phase !== "settled") return;
    const t = setTimeout(async () => {
      await fetch(`/api/vaults/${id}/items/${docId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "secured" }),
      });
      setItem((prev) => prev ? { ...prev, status: "secured" } : prev);
    }, 2000);
    return () => clearTimeout(t);
  }, [phase, id, docId]);

  const handleSecure = useCallback(() => {
    if (!hasManifest) return;
    setResetKey((k) => k + 1);
    setPhase("scrambling");
  }, [hasManifest]);

  const handleDelete = useCallback(async () => {
    setConfirmOpen(false);
    const name = item?.name ?? "Document";
    await fetch(`/api/vaults/${id}/items/${docId}`, { method: "DELETE" });
    router.push(`/vault/${id}?deletedIdx=${docId}&deletedName=${encodeURIComponent(name)}`);
  }, [id, docId, router, item]);

  const secureLabel = useMemo(() => {
    if (phase === "settled") return "Secured";
    if (phase !== "idle") return "Securing...";
    if (!hasManifest) return "Processing...";
    return "Secure";
  }, [phase, hasManifest]);

  const canSecure = phase === "idle" && hasManifest;

  // Render the scrambled markdown as blocks of parseText nodes
  const renderMarkedMarkdown = useCallback(() => {
    if (!markedMarkdown) return null;
    const active = phase === "scrambling" || phase === "exposed" || phase === "settled";
    const lines = markedMarkdown.split("\n");
    return lines.map((line, i) => {
      const trimmed = line.trim();
      if (!trimmed) return <div key={i} className="h-4" />;
      if (trimmed.startsWith("# ")) {
        return (
          <h1 key={i} className="text-[2.25rem] leading-tight font-bold text-neutral-100 mb-6">
            {parseText(trimmed.slice(2), `md-h1-${i}`, resetKey, active, abstractions, phase === "exposed", phase === "settled")}
          </h1>
        );
      }
      if (trimmed.startsWith("## ")) {
        return (
          <h2 key={i} className="text-2xl font-semibold text-neutral-100 mt-10 mb-3">
            {parseText(trimmed.slice(3), `md-h2-${i}`, resetKey, active, abstractions, phase === "exposed", phase === "settled")}
          </h2>
        );
      }
      if (trimmed.startsWith("### ")) {
        return (
          <h3 key={i} className="text-lg font-semibold text-neutral-200 mt-7 mb-2">
            {parseText(trimmed.slice(4), `md-h3-${i}`, resetKey, active, abstractions, phase === "exposed", phase === "settled")}
          </h3>
        );
      }
      if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
        return (
          <li key={i} className="text-[0.95rem] leading-relaxed text-neutral-400 ml-6 list-disc">
            {parseText(trimmed.slice(2), `md-li-${i}`, resetKey, active, abstractions, phase === "exposed", phase === "settled")}
          </li>
        );
      }
      return (
        <p key={i} className="text-[0.95rem] leading-relaxed text-neutral-400 mb-4">
          {parseText(trimmed, `md-p-${i}`, resetKey, active, abstractions, phase === "exposed", phase === "settled")}
        </p>
      );
    });
  }, [markedMarkdown, phase, resetKey, abstractions]);

  if (loading) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <span className="text-neutral-500 text-xs tracking-[0.2em] font-mono">LOADING...</span>
      </div>
    );
  }

  const scrambleActive = phase === "scrambling" || phase === "exposed" || phase === "settled";

  return (
    <>
      <div className="w-full h-full flex">
        {/* Left sidebar */}
        <div className="w-64 shrink-0 flex flex-col items-center pt-10 px-6">
          {item && (
            <>
              <div className="flex items-center gap-2 mb-2 self-start">
                <div
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor:
                      item.status === "compromised" ? "rgb(220,60,60)"
                        : item.status === "new" ? "rgb(163,230,53)"
                        : item.status === "secured" ? "rgb(200,200,200)"
                        : "rgb(115,115,115)",
                  }}
                />
                <span className="text-[9px] tracking-[0.2em] font-mono uppercase text-neutral-400">
                  {STATUS_LABEL[item.status] ?? item.status}
                </span>
              </div>

              <div
                className={`flex shadow-2xl w-full ${canSecure ? "cursor-pointer" : "cursor-default opacity-70"}`}
                onClick={canSecure ? handleSecure : undefined}
                onMouseEnter={() => canSecure && setCardHovered(true)}
                onMouseLeave={() => setCardHovered(false)}
              >
                <div className="bg-white flex flex-col justify-between p-4 flex-1" style={{ height: 90 }}>
                  <span className="text-[7px] tracking-[0.2em] text-neutral-400 font-mono uppercase">
                    {`INSTA_${String(item.code).padStart(2, "0")}_STG01-1`}
                  </span>
                  <span className="text-2xl font-medium text-neutral-900 leading-tight">
                    {secureLabel}
                  </span>
                </div>
                <div className="bg-white flex flex-col justify-between p-4 border-l border-neutral-200 overflow-hidden" style={{ width: 90, height: 90 }}>
                  <span className="text-[7px] tracking-[0.2em] text-neutral-400 font-mono">
                    {`SGQA_RF_${item.code}`}
                  </span>
                  <div className="relative overflow-hidden" style={{ height: 36 }}>
                    <span
                      className="absolute bottom-0 left-1 text-3xl font-medium text-neutral-900 leading-none"
                      style={{
                        transform: cardHovered ? "translateX(200%)" : "translateX(0)",
                        transition: "transform 500ms cubic-bezier(0.16, 1, 0.3, 1)",
                      }}
                    >
                      &#8594;
                    </span>
                    <span
                      className="absolute bottom-0 left-1 text-3xl font-medium text-neutral-900 leading-none"
                      style={{
                        transform: cardHovered ? "translateX(0)" : "translateX(-200%)",
                        transition: "transform 500ms cubic-bezier(0.16, 1, 0.3, 1)",
                      }}
                    >
                      &#8594;
                    </span>
                  </div>
                </div>
              </div>

              <div className="relative w-full mt-6 p-3">
                <span className="absolute top-0 left-0 w-3 h-3 border-t border-l border-neutral-500" />
                <span className="absolute bottom-0 right-0 w-3 h-3 border-b border-r border-neutral-500" />
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-600">STATUS</span>
                    <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-400">{item.status.toUpperCase()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-600">CODE</span>
                    <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-400">{item.code}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-600">CATEGORY</span>
                    <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-400">{item.category.toUpperCase()}</span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Center: Document */}
        <div ref={scrollRef} className="flex-1 min-w-0 overflow-y-auto scrollbar-hide py-10 px-12">
          <div className="max-w-2xl mx-auto">
            {phase !== "idle" && hasManifest ? (
              isMarkdown ? (
                renderMarkedMarkdown()
              ) : (
                markedContent.map((block, i) =>
                  renderScrambleBlock(
                    block, i, resetKey, scrambleActive, abstractions,
                    phase === "exposed", phase === "settled"
                  )
                )
              )
            ) : isMarkdown ? (
              <div className="prose prose-invert max-w-none">
                {rawMarkdown?.split("\n").map((line, i) => {
                  const trimmed = line.trim();
                  if (!trimmed) return <div key={i} className="h-4" />;
                  if (trimmed.startsWith("# ")) return <h1 key={i} className="text-[2.25rem] leading-tight font-bold text-neutral-50 mb-6">{trimmed.slice(2)}</h1>;
                  if (trimmed.startsWith("## ")) return <h2 key={i} className="text-2xl font-semibold text-neutral-50 mt-10 mb-3">{trimmed.slice(3)}</h2>;
                  if (trimmed.startsWith("### ")) return <h3 key={i} className="text-lg font-semibold text-neutral-200 mt-7 mb-2">{trimmed.slice(4)}</h3>;
                  if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) return <li key={i} className="text-[0.95rem] leading-relaxed text-neutral-400 ml-6 list-disc">{trimmed.slice(2)}</li>;
                  return <p key={i} className="text-[0.95rem] leading-relaxed text-neutral-400 mb-4">{trimmed}</p>;
                })}
              </div>
            ) : (
              content.map((block, i) => renderStaticBlock(block, i, blockRefs))
            )}
          </div>
        </div>

        {/* Right sidebar: Mini navbar (block-based docs only) */}
        {!isMarkdown && phase === "idle" && (
          <div
            className="relative shrink-0 w-16"
            onMouseEnter={() => setSidebarHovered(true)}
            onMouseLeave={() => setSidebarHovered(false)}
          >
            <div className="flex flex-col items-end pt-10 pr-4 gap-[6px]">
              {content.map((block, i) => (
                <div
                  key={i}
                  className={`h-[2px] transition-all duration-150 ${
                    i === activeIdx ? "bg-neutral-50 shadow-[0_0_6px_rgba(255,255,255,0.4)]" : BAR_DIM
                  }`}
                  style={{ width: BAR_WIDTH[block.type] }}
                />
              ))}
            </div>

            <div
              className={`absolute top-0 right-0 h-full bg-neutral-800/95 backdrop-blur-sm pt-10 pr-4 pl-5 flex flex-col gap-1 transition-all duration-100 ease-out overflow-hidden ${
                sidebarHovered ? "opacity-100 translate-x-0" : "opacity-0 translate-x-full pointer-events-none"
              }`}
            >
              {content.map((block, i) => (
                <span
                  key={i}
                  className={`font-mono tracking-wider whitespace-nowrap cursor-pointer ${LABEL_SIZE[block.type]} ${
                    i === activeIdx ? "!text-neutral-50" : ""
                  }`}
                  onClick={() => handleBarClick(i)}
                >
                  {getBarLabel(block)}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Delete Document"
        message={`Are you sure you want to delete "${item?.name ?? "this document"}"? This action cannot be undone.`}
        confirmLabel="DELETE"
        onConfirm={handleDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
};

export default DocViewerPage;
