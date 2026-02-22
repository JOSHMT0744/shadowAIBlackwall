"use client";

// THIS WILL GET REMOVED

import React from "react";
import type { RedactUpdate } from "@/lib/useRedactWebSocket";

interface RedactionProgressPanelProps {
  open: boolean;
  onClose: () => void;
  updates: RedactUpdate[];
  done: boolean;
  error: string | null;
}

const NODE_LABELS: Record<string, string> = {
  scrambler: "SCRAMBLER",
  descrambler: "DESCRAMBLER",
  supervisor: "SUPERVISOR",
};

const ScoreBar: React.FC<{ label: string; value: number | null | undefined }> = ({
  label,
  value,
}) => {
  const pct = value != null ? Math.round(value * 100) : null;
  return (
    <div className="flex items-center gap-3">
      <span className="text-[9px] tracking-[0.15em] font-mono text-neutral-500 w-20 shrink-0">
        {label}
      </span>
      <div className="flex-1 h-1.5 bg-neutral-800 overflow-hidden">
        <div
          className="h-full bg-lime-500 transition-all duration-500"
          style={{ width: pct != null ? `${pct}%` : "0%" }}
        />
      </div>
      <span className="text-[10px] font-mono text-neutral-400 w-10 text-right">
        {pct != null ? `${pct}%` : "—"}
      </span>
    </div>
  );
};

const RedactionProgressPanel: React.FC<RedactionProgressPanelProps> = ({
  open,
  onClose,
  updates,
  done,
  error,
}) => {
  if (!open) return null;

  const latest = updates.length > 0 ? updates[updates.length - 1] : null;

  const iteration = latest?.iteration ?? null;
  const privacy = latest?.privacy_score;
  const utility = latest?.utility_score;
  const combined = latest?.combined_score ?? latest?.best_q_score;
  const redactedText = latest?.best_redacted_text ?? latest?.redacted_text;
  const converged = latest?.converged;

  const nodeHistory = updates
    .filter((u) => u._source_node)
    .map((u) => u._source_node!);

  const currentNode = nodeHistory.length > 0 ? nodeHistory[nodeHistory.length - 1] : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div
        className="relative bg-neutral-900 border border-neutral-700 flex flex-col w-[560px] max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-800">
          <div className="flex items-center gap-3">
            <span
              className={`h-2 w-2 rounded-full ${
                error
                  ? "bg-red-500"
                  : done
                    ? "bg-lime-500"
                    : "bg-amber-400 animate-pulse"
              }`}
            />
            <h3 className="text-xs tracking-[0.2em] text-neutral-400 font-mono uppercase">
              {error
                ? "REDACTION FAILED"
                : done
                  ? "REDACTION COMPLETE"
                  : "REDACTING..."}
            </h3>
          </div>
          {(done || error) && (
            <button
              onClick={onClose}
              className="text-neutral-500 hover:text-neutral-200 text-xs font-mono tracking-wider transition-colors cursor-pointer"
            >
              CLOSE
            </button>
          )}
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-5 overflow-y-auto flex-1">
          {error && (
            <p className="text-red-400 text-xs font-mono leading-relaxed">
              {error}
            </p>
          )}

          {/* Pipeline steps */}
          <div className="flex items-center gap-2">
            {["scrambler", "descrambler", "supervisor"].map((node) => {
              const visited = nodeHistory.includes(node);
              const active = currentNode === node && !done;
              return (
                <React.Fragment key={node}>
                  <span
                    className={`text-[9px] font-mono tracking-[0.12em] px-2 py-1 border ${
                      active
                        ? "border-amber-500/60 text-amber-400 bg-amber-500/10"
                        : visited
                          ? "border-lime-600/40 text-lime-500"
                          : "border-neutral-700 text-neutral-600"
                    }`}
                  >
                    {NODE_LABELS[node] ?? node.toUpperCase()}
                  </span>
                  {node !== "supervisor" && (
                    <span className="text-neutral-700 text-[10px]">&rarr;</span>
                  )}
                </React.Fragment>
              );
            })}
            {iteration != null && (
              <span className="ml-auto text-[9px] font-mono text-neutral-500 tracking-wider">
                ITER {iteration}
              </span>
            )}
          </div>

          {/* Scores */}
          <div className="space-y-2">
            <ScoreBar label="PRIVACY" value={privacy} />
            <ScoreBar label="UTILITY" value={utility} />
            <ScoreBar label="Q SCORE" value={combined} />
          </div>

          {converged != null && (
            <div className="flex items-center gap-2">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  converged ? "bg-lime-500" : "bg-amber-400"
                }`}
              />
              <span className="text-[9px] font-mono tracking-[0.15em] text-neutral-500">
                {converged ? "CONVERGED" : "NOT YET CONVERGED"}
              </span>
            </div>
          )}

          {/* Redacted text preview */}
          {redactedText && (
            <div className="space-y-2">
              <span className="text-[9px] tracking-[0.15em] font-mono text-neutral-500">
                REDACTED OUTPUT
              </span>
              <div className="bg-neutral-950 border border-neutral-800 p-4 max-h-48 overflow-y-auto">
                <pre className="text-xs text-neutral-300 font-mono whitespace-pre-wrap leading-relaxed">
                  {redactedText}
                </pre>
              </div>
            </div>
          )}

          {/* Activity log */}
          {nodeHistory.length > 0 && (
            <div className="space-y-1">
              <span className="text-[9px] tracking-[0.15em] font-mono text-neutral-500">
                ACTIVITY
              </span>
              <div className="flex flex-wrap gap-1">
                {nodeHistory.map((node, i) => (
                  <span
                    key={i}
                    className="text-[8px] font-mono tracking-wider text-neutral-600 bg-neutral-800 px-1.5 py-0.5"
                  >
                    {NODE_LABELS[node] ?? node}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RedactionProgressPanel;
