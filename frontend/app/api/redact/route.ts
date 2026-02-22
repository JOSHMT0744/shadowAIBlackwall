import { NextResponse } from "next/server";

const BACKEND = "http://127.0.0.1:8000";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const opts = {
      method: "POST" as const,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120000),
    };
    let res = await fetch(`${BACKEND}/api/redact`, opts);
    if (res.status === 404) {
      res = await fetch(`${BACKEND}/redact`, opts);
    }
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (e) {
    return NextResponse.json(
      { detail: (e as Error).message },
      { status: 503 }
    );
  }
}
