"use client";

import { useCallback, useRef } from "react";

export interface RedactPayload {
  text: string;
  max_iterations?: number;
  framework?: string;
}

export interface RedactUpdate {
  _source_node?: string;
  _status?: string;
  error?: string;
  iteration?: number;
  privacy_score?: number;
  utility_score?: number;
  combined_score?: number;
  redacted_text?: string;
  best_redacted_text?: string;
  best_q_score?: number;
  converged?: boolean;
  [key: string]: unknown;
}

interface UseRedactWebSocketOptions {
  onMessage: (data: RedactUpdate) => void;
  onComplete?: () => void;
  onError?: (err: string) => void;
}

function getRedactUrls(): { healthUrl: string; streamUrl: string; batchUrl: string } {
  const env = process.env.NEXT_PUBLIC_WS_REDACT_URL;
  if (env && typeof window !== "undefined") {
    const base = env
      .replace(/^wss?:\/\//, "http://")
      .replace(/\/api\/ws\/redact$/, "")
      .replace(/localhost|0\.0\.0\.0/i, "127.0.0.1");
    return {
      healthUrl: `${base}/api/health`,
      streamUrl: `${base}/api/redact/stream`,
      batchUrl: `${base}/api/redact`,
    };
  }
  return {
    healthUrl: "/api/health",
    streamUrl: "/api/redact/stream",
    batchUrl: "/api/redact",
  };
}

export function useRedactWebSocket(options: UseRedactWebSocketOptions) {
  const abortRef = useRef<AbortController | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const connect = useCallback(async (payload: RedactPayload) => {
    abortRef.current?.abort();
    abortRef.current = new AbortController();

    const { healthUrl, streamUrl, batchUrl } = getRedactUrls();

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(healthUrl, {
        method: "GET",
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (!res.ok) throw new Error("Backend not ready");
    } catch {
      clearTimeout(timeoutId);
      optionsRef.current.onError?.(
        "Redaction service unavailable. Start the backend: uvicorn src.main:app --reload --port 8000"
      );
      return;
    }

    const body = JSON.stringify({
      text: payload.text,
      max_iterations: payload.max_iterations ?? 3,
      framework: payload.framework ?? "HIPAA",
    });
    const fetchOpts: RequestInit = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      signal: abortRef.current.signal,
    };

    let response = await fetch(streamUrl, fetchOpts);

    if (response.status === 404) {
      const batchRes = await fetch(batchUrl, fetchOpts);
      if (batchRes.ok) {
        try {
          const data = (await batchRes.json()) as RedactUpdate;
          optionsRef.current.onMessage({
            ...data,
            best_redacted_text: data.redacted_text ?? data.best_redacted_text,
            best_redaction_manifest: data.redaction_manifest ?? data.best_redaction_manifest,
          });
          optionsRef.current.onComplete?.();
        } catch {
          optionsRef.current.onError?.("Failed to parse redaction response");
        }
        return;
      }
    }

    try {
      if (!response.ok) {
        const t = await response.text();
        const msg =
          response.status === 404
            ? "Redaction stream not found. Restart the FastAPI backend (uvicorn src.main:app --reload --port 8000) from the backend directory."
            : t || `HTTP ${response.status}`;
        optionsRef.current.onError?.(msg);
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        optionsRef.current.onError?.("No response body");
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";
      let completed = false;
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const data: RedactUpdate = JSON.parse(trimmed);
            if (data._status === "COMPLETED") {
              completed = true;
              optionsRef.current.onComplete?.();
              reader.cancel();
              return;
            }
            if (data.error) {
              optionsRef.current.onError?.(data.error);
              reader.cancel();
              return;
            }
            optionsRef.current.onMessage(data);
          } catch {
            optionsRef.current.onError?.("Failed to parse server message");
            reader.cancel();
            return;
          }
        }
      }
      if (buffer.trim()) {
        try {
          const data: RedactUpdate = JSON.parse(buffer.trim());
          if (data._status === "COMPLETED") {
            completed = true;
            optionsRef.current.onComplete?.();
          } else if (data.error) {
            optionsRef.current.onError?.(data.error);
          } else {
            optionsRef.current.onMessage(data);
          }
        } catch {
          optionsRef.current.onError?.("Failed to parse server message");
        }
      }
      if (!completed) {
        optionsRef.current.onComplete?.();
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      optionsRef.current.onError?.(
        (e as Error).message ?? "Connection error"
      );
    } finally {
      abortRef.current = null;
    }
  }, []);

  const disconnect = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  return { connect, disconnect };
}
