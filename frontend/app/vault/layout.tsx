"use client";

import React from "react";
import Link from "next/link";
import { BreadcrumbProvider, useBreadcrumb } from "@/lib/vaultBreadcrumb";
import BlackwallLogo from "@/components/BlackwallLogo";

const BreadcrumbBar = () => {
  const { segment, action } = useBreadcrumb();

  return (
    <div className="w-full px-8 py-3 flex justify-between items-center shrink-0 border-b border-neutral-700/50">
      <div className="flex items-center gap-1.5 text-xs font-mono tracking-wider">
        <Link href="/menu" className="flex items-center gap-1.5 text-neutral-500 hover:text-neutral-300 transition-colors">
          <BlackwallLogo size={16} fill="currentColor" />
          BLACKWALL
        </Link>
        {segment.vaultId && (
          <>
            <span className="text-neutral-600">&gt;</span>
            <Link
              href={`/vault/${segment.vaultId}`}
              className="text-neutral-400 hover:text-neutral-200 transition-colors"
            >
              Vault
            </Link>
            <span className="text-neutral-600">:</span>
            <Link
              href={`/vault/${segment.vaultId}`}
              className="text-lime-400 hover:text-lime-300 transition-colors"
            >
              {segment.vaultName ?? segment.vaultId}
            </Link>
          </>
        )}
        {segment.docName && (
          <>
            <span className="text-neutral-600">&gt;</span>
            <span className="text-neutral-300">{segment.docName}</span>
          </>
        )}
      </div>
      {action}
    </div>
  );
};

export default function VaultLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <BreadcrumbProvider>
      <div className="w-full h-screen bg-neutral-800 flex flex-col text-neutral-50 overflow-hidden">
        <BreadcrumbBar />
        <div className="flex-1 min-h-0">{children}</div>
      </div>
    </BreadcrumbProvider>
  );
}
