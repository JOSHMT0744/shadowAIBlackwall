"use client";

import React, { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    pdfjsLib: {
      getDocument: (src: string) => { promise: Promise<PDFDoc> };
      GlobalWorkerOptions: { workerSrc: string };
    };
  }
}

interface PDFDoc {
  getPage: (num: number) => Promise<PDFPage>;
}

interface PDFPage {
  getViewport: (opts: { scale: number }) => { width: number; height: number };
  render: (ctx: {
    canvasContext: CanvasRenderingContext2D;
    viewport: { width: number; height: number };
  }) => { promise: Promise<void> };
}

export default function LoadPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const script = document.createElement("script");
    script.src =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.9.155/pdf.min.mjs";
    script.type = "module";

    const inlineScript = document.createElement("script");
    inlineScript.type = "module";
    inlineScript.textContent = `
      import * as pdfjsLib from "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.9.155/pdf.min.mjs";
      pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.9.155/pdf.worker.min.mjs";
      window.pdfjsLib = pdfjsLib;
      window.dispatchEvent(new Event("pdfjsReady"));
    `;

    const handleReady = async () => {
      const canvas = canvasRef.current;
      if (!canvas || !window.pdfjsLib) return;

      const pdf = await window.pdfjsLib.getDocument("/HackEurope.pdf").promise;
      const page = await pdf.getPage(1);

      const scale = 2;
      const viewport = page.getViewport({ scale });

      canvas.width = viewport.width;
      canvas.height = viewport.height;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      await page.render({ canvasContext: ctx, viewport }).promise;
      setLoaded(true);
    };

    window.addEventListener("pdfjsReady", handleReady);
    document.head.appendChild(inlineScript);

    return () => {
      window.removeEventListener("pdfjsReady", handleReady);
      inlineScript.remove();
    };
  }, []);

  return (
    <div className="w-full h-screen flex justify-center items-center">
      <div className="relative h-4/5 rounded-lg shadow-2xl overflow-hidden">
        <canvas
          ref={canvasRef}
          className="h-full w-auto"
          style={{ opacity: loaded ? 1 : 0, transition: "opacity 0.3s" }}
        />

        {/* Glass blur layer */}
        <div
          className="absolute inset-0 rounded-lg overflow-hidden z-10"
          style={{
            backdropFilter: "blur(4px)",
            WebkitBackdropFilter: "blur(4px)",
            backgroundColor: "rgba(0, 0, 0, 0.08)",
          }}
        />

        {/* Glass glow layer (inner highlights) */}
        <div
          className="absolute inset-0 rounded-lg overflow-hidden pointer-events-none z-20"
          style={{
            boxShadow:
              "inset 2px 2px 0px -2px rgba(255, 255, 255, 0.7), inset 0 0 3px 1px rgba(255, 255, 255, 0.7)",
          }}
        />

        {/* Playground element */}
        <div className="absolute inset-0 z-30 flex items-center justify-center">
          <div className="px-4 py-2 bg-neutral-320 text-neutral-950">
            Loading Messaging
          </div>
        </div>
      </div>
    </div>
  );
}
