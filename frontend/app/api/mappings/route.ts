import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const MAPPINGS_DIR = path.join(process.cwd(), "data", "mappings");

function sanitize(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 200);
}

export async function POST(req: Request) {
  const body = await req.json();
  const { filename, content, abstractions } = body;

  if (!filename || !content || !abstractions) {
    return NextResponse.json(
      { error: "filename, content, and abstractions are required" },
      { status: 400 }
    );
  }

  if (!fs.existsSync(MAPPINGS_DIR)) {
    fs.mkdirSync(MAPPINGS_DIR, { recursive: true });
  }

  const safeName = sanitize(filename);
  const mappingPath = path.join(MAPPINGS_DIR, `${safeName}.mapping.json`);

  fs.writeFileSync(
    mappingPath,
    JSON.stringify({ content, abstractions }, null, 2),
    "utf-8"
  );

  return NextResponse.json({ success: true, mappingFile: `${safeName}.mapping.json` });
}
