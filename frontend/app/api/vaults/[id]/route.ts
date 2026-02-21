import { NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/vaultStore";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const store = readStore();
  const vault = store.vaults[id];

  if (!vault) {
    return NextResponse.json({ error: "Vault not found" }, { status: 404 });
  }

  let changed = false;
  vault.items = vault.items.map((item) => {
    if (item.status === "new") {
      changed = true;
      return { ...item, status: "unsecured" as const };
    }
    return item;
  });

  if (changed) {
    writeStore(store);
  }

  return NextResponse.json(vault);
}
