"use client";

import React, { Suspense, useEffect, useState, useCallback } from "react";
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
    timing: { duration: 600, iterations: 1 },
    glitchTimeSpan: false,
    shake: { velocity: 15, amplitudeX: 0.05, amplitudeY: 0.02 },
    slice: { count: 6, velocity: 12, minHeight: 0.02, maxHeight: 0.15, hueRotate: false },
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
    <div className="flex-1 h-full opacity-50 cursor-pointer" onClick={onClick}>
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
    className="flex-1 cursor-pointer h-full bg-neutral-900 border border-neutral-600 flex flex-col p-2"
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
            onClick={() => { if (name.trim()) onCreate(name.trim()); }}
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

const TOTAL_SLOTS = 6;

const Page = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isIntro = searchParams.get("intro") === "1";

  const [vaults, setVaults] = useState<VaultSummary[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [pendingSlot, setPendingSlot] = useState<number | null>(null);
  const [slotMap, setSlotMap] = useState<(string | null)[]>(Array(TOTAL_SLOTS).fill(null));
  const [glitchTriggers, setGlitchTriggers] = useState([0, 0, 0, 0, 0, 0]);

  useEffect(() => {
    fetch("/api/vaults")
      .then((r) => r.json())
      .then((data: VaultSummary[]) => {
        setVaults(data);
        setSlotMap((prev) => {
          const next = [...prev];
          data.forEach((v, i) => {
            if (i < TOTAL_SLOTS) next[i] = v.id;
          });
          return next;
        });
      });
  }, []);

  const freeUploadSlots = slotMap.filter((s) => s === null).length;

  useEffect(() => {
    if (freeUploadSlots === 0) return;
    let timeout: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const delay = 1500 + Math.random() * 2000;
      timeout = setTimeout(() => {
        const freeIndices = slotMap.map((s, i) => (s === null ? i : -1)).filter((i) => i >= 0);
        if (freeIndices.length > 0) {
          const idx = freeIndices[Math.floor(Math.random() * freeIndices.length)];
          setGlitchTriggers((prev) => { const n = [...prev]; n[idx]++; return n; });
        }
        schedule();
      }, delay);
    };
    schedule();
    return () => clearTimeout(timeout);
  }, [freeUploadSlots, slotMap]);

  const handleUploadClick = (slotIdx: number) => {
    setPendingSlot(slotIdx);
    setDialogOpen(true);
  };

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
        if (pendingSlot !== null) {
          setSlotMap((prev) => {
            const next = [...prev];
            next[pendingSlot] = created.id;
            return next;
          });
        }
        setPendingSlot(null);
        router.push(`/vault/${created.id}`);
      }
    },
    [router, pendingSlot]
  );

  const vaultById = (id: string) => vaults.find((v) => v.id === id);

  const renderSlot = (slotIdx: number) => {
    const vaultId = slotMap[slotIdx];
    if (vaultId) {
      const vault = vaultById(vaultId);
      if (vault) {
        return (
          <VaultCard
            key={vault.id}
            vault={vault}
            onClick={() => router.push(`/vault/${vault.id}`)}
          />
        );
      }
    }
    return (
      <UploadCard
        key={`upload-${slotIdx}`}
        onClick={() => handleUploadClick(slotIdx)}
        glitchTrigger={glitchTriggers[slotIdx]}
      />
    );
  };

  return (
    <div className="w-screen h-screen relative overflow-hidden bg-neutral-800">
      <div className="w-full h-full p-16 space-y-6">
        {/* Top row: slots 0, 1, 2 */}
        <div className="h-1/2 w-full flex space-x-4">
          {renderSlot(0)}
          {renderSlot(1)}
          {renderSlot(2)}
        </div>
        {/* Bottom row: slots 3, 4, 5 */}
        <div className="h-1/2 w-full flex space-x-4">
          {renderSlot(3)}
          {renderSlot(4)}
          {renderSlot(5)}
        </div>
      </div>

      <NamingDialog
        open={dialogOpen}
        onClose={() => { setDialogOpen(false); setPendingSlot(null); }}
        onCreate={handleCreateVault}
      />
    </div>
  );
};

const PageWrapper = () => (
  <Suspense fallback={<div className="w-screen h-screen bg-neutral-800" />}>
    <Page />
  </Suspense>
);

export default PageWrapper;
