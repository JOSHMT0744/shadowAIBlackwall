import { NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/vaultStore";

export async function GET() {
  const store = readStore();
  const list = Object.entries(store.vaults).map(([id, v]) => ({
    id,
    name: v.name,
    code: v.code,
    itemCount: v.items.length,
  }));
  return NextResponse.json(list);
}

export async function POST(req: Request) {
  const { name, code } = await req.json();
  const store = readStore();

  const id = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  if (store.vaults[id]) {
    return NextResponse.json({ error: "Vault already exists" }, { status: 409 });
  }

  store.vaults[id] = {
    name,
    code: code ?? Math.floor(Math.random() * 90) + 10,
    items: [],
    pendingUploads: [],
  };

  writeStore(store);
  return NextResponse.json({ id, name: store.vaults[id].name, code: store.vaults[id].code, itemCount: 0 });
}
