import { readStore, writeStore } from "@/lib/vaultStore";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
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
  } catch (error: any) {
    console.error(`[API] Error fetching vault:`, error);
    return NextResponse.json(
      { error: error.message || "Internal Server Error" },
      { status: 500 },
    );
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;

  if (id === "example") {
    return NextResponse.json(
      { error: "The example vault is protected and cannot be deleted" },
      { status: 403 },
    );
  }

  const store = readStore();

  if (!store.vaults[id]) {
    return NextResponse.json({ error: "Vault not found" }, { status: 404 });
  }

  delete store.vaults[id];
  writeStore(store);

  return NextResponse.json({ success: true });
}
