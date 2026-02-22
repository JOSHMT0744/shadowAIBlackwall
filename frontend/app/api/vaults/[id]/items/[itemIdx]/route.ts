import { readStore, writeStore } from "@/lib/vaultStore";
import fs from "fs";
import { NextResponse } from "next/server";
import path from "path";

const DEFAULT_DOC = [
  { type: "title", text: "New Document" },
  {
    type: "p",
    text: "This document has not yet been processed. Content will appear here once the document has been analyzed and structured by the system.",
  },
];

type Params = { params: Promise<{ id: string; itemIdx: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { id, itemIdx } = await params;
  const store = readStore();
  const vault = store.vaults[id];

  if (!vault) {
    return NextResponse.json({ error: "Vault not found" }, { status: 404 });
  }

  const idx = parseInt(itemIdx, 10);
  if (isNaN(idx) || idx < 0 || idx >= vault.items.length) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }

  const item = vault.items[idx];

  if (item.docFile) {
    const docPath = path.join(process.cwd(), "public", "docs", item.docFile);
    try {
      const raw = fs.readFileSync(docPath, "utf-8");

      if (item.status === "new" || item.status === "unsecured") {
        let extractedText = "";
        if (item.docFile.endsWith(".md")) {
          extractedText = raw;
        } else {
          try {
            const parsed = JSON.parse(raw);
            extractedText = parsed.find((b: any) => b.type === "p")?.text || "";
          } catch {
            extractedText = raw;
          }
        }

        if (extractedText) {
          fetch("http://127.0.0.1:8000/api/redact/async", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              doc_id: item.docFile,
              text: extractedText,
              max_iterations: 3,
              framework: "HIPAA",
            }),
          }).catch((err) =>
            console.error("Failed to trigger async redaction from GET", err),
          );
        }
      }

      if (item.docFile.endsWith(".md")) {
        return NextResponse.json({ item, markdown: raw });
      }
      return NextResponse.json({ item, content: JSON.parse(raw) });
    } catch {
      return NextResponse.json({ item, content: DEFAULT_DOC });
    }
  }

  return NextResponse.json({ item, content: DEFAULT_DOC });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id, itemIdx } = await params;
  const store = readStore();
  const vault = store.vaults[id];

  if (!vault) {
    return NextResponse.json({ error: "Vault not found" }, { status: 404 });
  }

  const idx = parseInt(itemIdx, 10);
  if (isNaN(idx) || idx < 0 || idx >= vault.items.length) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }

  vault.items.splice(idx, 1);
  writeStore(store);

  return NextResponse.json({ success: true });
}
