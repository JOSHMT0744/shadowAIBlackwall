import { NextResponse } from "next/server";

const BACKEND = process.env.REDACT_BACKEND_URL || "http://127.0.0.1:8000";

export async function GET() {
  try {
    console.log("[API/health] Checking backend health...");
    const res = await fetch(`${BACKEND}/api/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    const data = await res.json();
    console.log("[API/health] Backend status:", data.status);
    return NextResponse.json(data, { status: res.status });
  } catch (e) {
    console.error("[API/health] Backend unreachable:", (e as Error).message);
    return NextResponse.json(
      { status: "error", detail: (e as Error).message },
      { status: 503 }
    );
  }
}
