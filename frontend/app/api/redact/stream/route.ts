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
    let res = await fetch(`${BACKEND}/api/redact/stream`, opts);
    if (res.status === 404) {
      res = await fetch(`${BACKEND}/redact/stream`, opts);
    }

    if (!res.ok) {
      const text = await res.text();
      return NextResponse.json(
        { detail: text || `HTTP ${res.status}` },
        { status: res.status }
      );
    }

    if (!res.body) {
      return NextResponse.json(
        { detail: "No response body" },
        { status: 502 }
      );
    }

    return new Response(res.body, {
      headers: {
        "Content-Type": res.headers.get("Content-Type") ?? "application/x-ndjson",
      },
    });
  } catch (e) {
    return NextResponse.json(
      { detail: (e as Error).message },
      { status: 503 }
    );
  }
}
