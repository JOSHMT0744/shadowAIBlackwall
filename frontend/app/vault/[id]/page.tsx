"use client";

import React, { Suspense, useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Upload } from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useBreadcrumb } from "@/lib/vaultBreadcrumb";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useRedactWebSocket, type RedactUpdate } from "@/lib/useRedactWebSocket";

type Status = "secured" | "unsecured" | "compromised" | "new";

interface DocItem {
  name: string;
  category: string;
  code: number;
  status: Status;
  redactedText?: string;
  redactionManifest?: { original: string; redacted: string; category: string }[];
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

const GHOST_COLOR = "rgb(245,158,11)";

const VaultPage = () => {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSegment, setAction } = useBreadcrumb();

  const deletedIdx = searchParams.get("deletedIdx");
  const deletedName = searchParams.get("deletedName");

  const [vaultName, setVaultName] = useState("");
  const [items, setItems] = useState<DocItem[]>([]);
  const [initialCount, setInitialCount] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const isProtected = id === "example";

  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [revealedCount, setRevealedCount] = useState(0);
  const [freshIndices, setFreshIndices] = useState<Set<number>>(new Set());
  const [fadingOut, setFadingOut] = useState<Set<number>>(new Set());
  const [typeProgress, setTypeProgress] = useState<Record<number, number>>({});
  const prevSnap = useRef<Record<number, { angleDeg: number; isLeft: boolean }>>({});
  const frozenPos = useRef<Record<number, { angleDeg: number; isLeft: boolean }>>({});
  const staggerPlayed = useRef(false);

  const [ghostIdx, setGhostIdx] = useState<number | null>(null);
  const [ghostSliding, setGhostSliding] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Background redaction stream state
  const redactUpdatesRef = useRef<RedactUpdate[]>([]);
  const redactingItemIdxRef = useRef<number | null>(null);

  const patchItem = useCallback(async (itemIdx: number, updates: RedactUpdate[]) => {
    const last = [...updates].reverse().find(
      (u) => u.best_redacted_text || u.redacted_text
    );
    const lastManifest = [...updates].reverse().find(
      (u) => (u as Record<string, unknown>).best_redaction_manifest || (u as Record<string, unknown>).redaction_manifest
    );

    const redactedText = last?.best_redacted_text ?? last?.redacted_text;
    const manifest =
      (lastManifest as Record<string, unknown>)?.best_redaction_manifest ??
      (lastManifest as Record<string, unknown>)?.redaction_manifest;

    if (!redactedText) return;

    const manifestEntries = Array.isArray(manifest)
      ? manifest.map((e: { original?: string; redacted?: string; category?: string }) => ({
          original: e.original ?? "",
          redacted: e.redacted ?? "",
          category: e.category ?? "",
        }))
      : [];

    const res = await fetch(`/api/vaults/${id}/items/${itemIdx}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        redactedText,
        redactionManifest: manifestEntries,
        status: "secured",
      }),
    });

    if (!res.ok) return;
    const { item } = (await res.json()) as { item: DocItem };
    setItems((prev) => {
      const next = [...prev];
      if (next[itemIdx] && item) {
        next[itemIdx] = { ...next[itemIdx], ...item };
      }
      return next;
    });
  }, [id]);

  const { connect: connectWs, disconnect: disconnectWs } = useRedactWebSocket({
    onMessage: (data) => {
      redactUpdatesRef.current = [...redactUpdatesRef.current, data];
    },
    onComplete: () => {
      const idx = redactingItemIdxRef.current;
      if (idx !== null) {
        patchItem(idx, redactUpdatesRef.current);
      }
      redactingItemIdxRef.current = null;
      redactUpdatesRef.current = [];
    },
    onError: (err) => {
      console.error("Redaction stream error:", err);
      redactingItemIdxRef.current = null;
      redactUpdatesRef.current = [];
    },
  });

  useEffect(() => {
    fetch(`/api/vaults/${id}`)
      .then((r) => r.json())
      .then((vault) => {
        let fetchedItems: DocItem[] = vault.items ?? [];
        const delIdx = deletedIdx !== null ? Number(deletedIdx) : null;

        if (delIdx !== null && !isNaN(delIdx) && deletedName) {
          const ghost: DocItem = {
            name: decodeURIComponent(deletedName),
            category: "",
            code: 0,
            status: "secured",
          };
          fetchedItems = [
            ...fetchedItems.slice(0, delIdx),
            ghost,
            ...fetchedItems.slice(delIdx),
          ];
          setGhostIdx(delIdx);
        }

        setVaultName(vault.name ?? id);
        setItems(fetchedItems);
        setInitialCount(fetchedItems.length);
        setPendingCount(vault.pendingUploads?.length ?? 0);
        setLoading(false);
        setSegment({ vaultId: id, vaultName: vault.name ?? id });
      });
  }, [id, setSegment, deletedIdx, deletedName]);

  useEffect(() => {
    if (isProtected) {
      setAction(null);
    } else {
      setAction(
        <button
          onClick={() => setConfirmOpen(true)}
          className="flex items-center gap-2 px-4 py-1.5 bg-neutral-900 border border-amber-500/40 text-amber-400 text-xs font-mono tracking-[0.15em] uppercase cursor-pointer hover:border-amber-400 hover:text-amber-300 transition-colors"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          DELETE VAULT
        </button>
      );
    }
    return () => setAction(null);
  }, [isProtected, setAction]);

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

    positions.forEach(({ cos }, i) => {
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
    if (loading || initialCount === 0 || staggerPlayed.current) return;
    let count = 0;
    const tid = setInterval(() => {
      count++;
      setRevealedCount(count);
      if (count >= initialCount) {
        clearInterval(tid);
        staggerPlayed.current = true;
      }
    }, STAGGER_MS);
    return () => clearInterval(tid);
  }, [loading, initialCount]);

  useEffect(() => {
    if (ghostIdx === null || loading) return;
    const staggerDone = initialCount * STAGGER_MS + 200;

    const t1 = setTimeout(() => setGhostSliding(true), staggerDone);
    const t2 = setTimeout(() => {
      prevSnap.current = {};
      setItems((prev) => prev.filter((_, i) => i !== ghostIdx));
      setInitialCount((c) => c - 1);
      setGhostIdx(null);
      setGhostSliding(false);
      window.history.replaceState({}, "", `/vault/${id}`);
    }, staggerDone + 700);

    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [ghostIdx, loading, initialCount, id]);

  const handleUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (!files || files.length === 0) return;
      const fileList = Array.from(files);
      e.target.value = "";

      const uploadOne = async (file: File): Promise<void> => {
        const formData = new FormData();
        formData.append("file", file);

        const res = await fetch(`/api/vaults/${id}/items`, {
          method: "POST",
          body: formData,
        });
        const data = await res.json();

        if (data.item) {
          const newIdx = items.length;
          setItems((prev) => {
            const idx = prev.length;
            setTimeout(() => {
              setFreshIndices((s) => new Set(s).add(idx));
              setRevealedCount((c) => c + 1);
            }, 450);
            return [...prev, data.item as DocItem];
          });
          setPendingCount(data.remainingUploads ?? 0);

          const ext = file.name.split(".").pop()?.toLowerCase();
          if ((ext === "md" || ext === "txt") && file.size > 0) {
            const content = await file.text();
            if (content.trim()) {
              redactUpdatesRef.current = [];
              redactingItemIdxRef.current = newIdx;
              connectWs({ text: content, max_iterations: 3, framework: "HIPAA" });
            }
          }
        } else if (data.error) {
          console.error("Upload failed:", data.error);
          throw new Error(data.error);
        }
      };

      for (const file of fileList) {
        await uploadOne(file);
      }
    },
    [id, connectWs, items.length]
  );

  const handleDeleteVault = useCallback(async () => {
    setConfirmOpen(false);
    await fetch(`/api/vaults/${id}`, { method: "DELETE" });
    router.push("/menu");
  }, [id, router]);

  const handleDocClick = useCallback(
    (idx: number) => {
      router.push(`/vault/${id}/${idx}`);
    },
    [id, router]
  );

  const hovered =
    hoveredIndex !== null && hoveredIndex < items.length
      ? { item: items[hoveredIndex], pos: positions[hoveredIndex] }
      : null;

  if (loading) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <span className="text-neutral-500 text-xs tracking-[0.2em] font-mono">LOADING...</span>
      </div>
    );
  }

  return (
    <>
      <div className="w-full h-full relative overflow-hidden select-none">
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".txt,.md,.json"
            className="hidden"
            aria-hidden
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={handleUpload}
            className="text-neutral-500 hover:text-neutral-50 transition-colors duration-150 cursor-pointer"
          >
            <Upload className="h-5 w-5" />
          </button>
          <span className="text-[10px] tracking-[0.2em] text-neutral-500 font-mono">
            secure.link
          </span>
          <span className="text-[8px] tracking-[0.15em] text-neutral-600 font-mono">
            multiple files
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

            const isGhost = ghostIdx !== null && i === ghostIdx;
            const isActive = hoveredIndex === i && !isGhost;
            const palette = STATUS_COLOR[item.status];
            const isOriginal = i < initialCount;
            const revealed = isOriginal
              ? revealOrder[i] < revealedCount
              : freshIndices.has(i);

            const baseR = revealed
              ? RADIUS + (isActive ? HOVER_PUSH : 0)
              : isOriginal ? RADIUS : RADIUS + 180;
            const r = isGhost && ghostSliding ? RADIUS + 360 : baseR;

            const displayText = isTyping
              ? item.name.slice(0, typeProgress[i])
              : item.name;

            const itemColor = isGhost
              ? GHOST_COLOR
              : isActive ? palette.hover : palette.base;
            const itemOpacity = isGhost && ghostSliding
              ? 0
              : isFading ? 0 : revealed ? 1 : 0;

            return (
              <span
                key={isGhost ? `ghost-${item.name}` : `${item.name}-${i}`}
                onMouseEnter={isGhost ? undefined : () => setHoveredIndex(i)}
                onMouseLeave={isGhost ? undefined : () => setHoveredIndex(null)}
                onClick={isGhost ? undefined : () => handleDocClick(i)}
                className={`absolute whitespace-nowrap text-xs tracking-[0.18em] font-medium font-mono ${isGhost ? "pointer-events-none" : "cursor-pointer"}`}
                style={{
                  left: 0,
                  top: 0,
                  color: itemColor,
                  opacity: itemOpacity,
                  transformOrigin: "0 0",
                  transform: isLeft
                    ? `rotate(${angleDeg}deg) translateX(${r}px) rotate(180deg) translateX(-100%) translateY(-50%)`
                    : `rotate(${angleDeg}deg) translateX(${r}px) translateY(-50%)`,
                  transition: isGhost
                    ? "transform 650ms cubic-bezier(0.16, 1, 0.3, 1), opacity 650ms ease"
                    : isFading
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
              <span className="text-2xl font-medium text-neutral-900 leading-tight">
                {hovered ? "View" : "\u00A0"}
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
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/eye.svg" alt="" className="w-12 h-12 self-center" style={{ marginTop: 10 }} />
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

      <ConfirmDialog
        open={confirmOpen}
        title="Delete Vault"
        message={`Are you sure you want to delete the vault "${vaultName}"? All documents inside will be permanently removed.`}
        confirmLabel="DELETE"
        onConfirm={handleDeleteVault}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
};

const VaultPageWrapper = () => (
  <Suspense fallback={<div className="w-full h-full flex items-center justify-center"><span className="text-neutral-500 text-xs tracking-[0.2em] font-mono">LOADING...</span></div>}>
    <VaultPage />
  </Suspense>
);

export default VaultPageWrapper;
