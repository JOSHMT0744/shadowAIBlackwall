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

function streamBaseUrl(): string {
  const url =
    process.env.NEXT_PUBLIC_WS_REDACT_URL ?? "ws://localhost:8000/api/ws/redact";
  const base = url
    .replace(/^wss?:\/\//, "http://")
    .replace(/\/api\/ws\/redact$/, "");
  return base.replace(/localhost|0\.0\.0\.0/i, "127.0.0.1");
}

/** Use streaming HTTP (NDJSON) so redaction works without WebSocket (e.g. Windows). */
export function useRedactWebSocket(options: UseRedactWebSocketOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const connect = useCallback(async (payload: RedactPayload) => {
    if (wsRef.current) {
      wsRef.current.close();
    }

    const baseUrl = streamBaseUrl();
    const ws = new WebSocket(`${baseUrl}/api/ws/redact`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          text: payload.text,
          max_iterations: payload.max_iterations ?? 3,
          framework: payload.framework ?? "HIPAA",
        })
      );
    };

    ws.onmessage = (e) => {
      try {
        const data: RedactUpdate = JSON.parse(e.data);

        if (data._status === "COMPLETED") {
          optionsRef.current.onComplete?.();
          return;
        }
        if (data.error) {
          optionsRef.current.onError?.(data.error);
          return;
        }

        optionsRef.current.onMessage(data);
      } catch {
        optionsRef.current.onError?.("Failed to parse server message");
      }
    };

    ws.onerror = () => {
      optionsRef.current.onError?.(
        "Could not connect to redaction service. Start the FastAPI backend from the backend directory: uvicorn src.main:app --reload --port 8000"
      );
    };

    ws.onclose = (ev) => {
      wsRef.current = null;
      if (!ev.wasClean && ev.code !== 1000) {
        optionsRef.current.onError?.(
          "Connection closed. Ensure the FastAPI backend is running: uvicorn src.main:app --reload --port 8000"
        );
      }
    };
  }, []);

  const disconnect = useCallback(() => {
    wsRef.current?.close();
    wsRef.current = null;
  }, []);

  return { connect, disconnect };
}
