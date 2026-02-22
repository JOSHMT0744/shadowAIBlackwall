import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const MAPPINGS_DIR = path.join(process.cwd(), "data", "mappings");

function sanitize(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 200);
}

type Params = { params: Promise<{ filename: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { filename } = await params;
  const safeName = sanitize(decodeURIComponent(filename));
  const mappingPath = path.join(MAPPINGS_DIR, `${safeName}.mapping.json`);

  if (!fs.existsSync(mappingPath)) {
    return NextResponse.json({ error: "Mapping not found" }, { status: 404 });
  }

  const raw = fs.readFileSync(mappingPath, "utf-8");
  const data = JSON.parse(raw);

  return NextResponse.json(data);
}
