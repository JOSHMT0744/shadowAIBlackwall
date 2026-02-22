import { NextResponse } from "next/server";

const BACKEND = process.env.REDACT_BACKEND_URL || "http://127.0.0.1:8000";

export async function POST(req: Request) {
  try {
    console.log("[API/redact] Forwarding redaction request to backend...");
    const body = await req.json();
    const opts = {
      method: "POST" as const,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120_000),
    };
    let res = await fetch(`${BACKEND}/api/redact`, opts);
    if (res.status === 404) {
      console.log("[API/redact] /api/redact 404, falling back to /redact");
      res = await fetch(`${BACKEND}/redact`, opts);
    }
    const data = await res.json();
    console.log("[API/redact] Backend responded:", res.status, "manifest entries:", data?.redaction_manifest?.length ?? 0);
    return NextResponse.json(data, { status: res.status });
  } catch (e) {
    console.error("[API/redact] Error:", (e as Error).message);
    return NextResponse.json(
      { detail: (e as Error).message },
      { status: 503 }
    );
  }
}
