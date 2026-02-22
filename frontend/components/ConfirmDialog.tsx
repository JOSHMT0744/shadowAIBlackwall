"use client";

import React from "react";

interface ConfirmDialogProps {
  open: boolean;
  title?: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title = "Confirm",
  message,
  confirmLabel = "CONFIRM",
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={onCancel}
    >
      <div className="absolute inset-0 bg-black/60" />
      <div
        className="relative bg-neutral-900 border border-neutral-600 p-8 flex flex-col gap-6 w-[420px] max-w-[calc(100vw-2rem)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm tracking-[0.2em] text-neutral-400 font-mono uppercase">
          {title}
        </h3>
        <p className="text-neutral-300 text-sm leading-relaxed break-words overflow-hidden">{message}</p>
        <div className="flex gap-3">
          <button
            onClick={onConfirm}
            className="flex-1 py-3 bg-red-600 text-neutral-50 text-sm tracking-wider font-medium hover:bg-red-500 transition-colors cursor-pointer"
          >
            {confirmLabel}
          </button>
          <button
            onClick={onCancel}
            className="flex-1 py-3 border border-neutral-600 text-neutral-400 text-sm tracking-wider hover:text-neutral-50 transition-colors cursor-pointer"
          >
            CANCEL
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
