import { DocItem, readStore, writeStore } from "@/lib/vaultStore";
import fs from "fs";
import { NextResponse } from "next/server";
import path from "path";

const REAL_DOCS_DIR = path.join(
  process.cwd(),
  "..",
  "backend",
  "data",
  "training_docs",
  "Doctors_Note",
  "Easy",
);
const DOCS_DIR = path.join(process.cwd(), "public", "docs");

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "upload";
}

function randomRealDoc(name?: string): DocItem {
  if (!fs.existsSync(REAL_DOCS_DIR)) {
    return {
      name: name ?? `Patient Report`,
      category: "Clinical",
      code: Math.floor(Math.random() * 900) + 100,
      status: "new",
    };
  }
  const files = fs.readdirSync(REAL_DOCS_DIR).filter((f) => f.endsWith(".txt"));
  if (files.length === 0) {
    return {
      name: name ?? `Patient Report`,
      category: "Clinical",
      code: Math.floor(Math.random() * 900) + 100,
      status: "new",
    };
  }
  const randomFile = files[Math.floor(Math.random() * files.length)];
  const sourcePath = path.join(REAL_DOCS_DIR, randomFile);
  const rawText = fs.readFileSync(sourcePath, "utf-8");

  if (!fs.existsSync(DOCS_DIR)) {
    fs.mkdirSync(DOCS_DIR, { recursive: true });
  }

  const uniqueName = `sample-${Date.now()}-${randomFile}`;
  const docContent = JSON.stringify([
    { type: "title", text: randomFile.replace(".txt", "").replace(/_/g, " ") },
    { type: "p", text: rawText },
  ]);
  const jsonName = `${path.basename(uniqueName, path.extname(uniqueName))}.json`;
  fs.writeFileSync(path.join(DOCS_DIR, jsonName), docContent, "utf-8");

  return {
    name: name ?? randomFile.replace(".txt", "").replace(/_/g, " "),
    category: "Doctors Note",
    code: Math.floor(Math.random() * 900) + 100,
    status: "new",
    docFile: jsonName,
  };
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const store = readStore();
  const vault = store.vaults[id];

  if (!vault) {
    return NextResponse.json({ error: "Vault not found" }, { status: 404 });
  }

  let doc: DocItem;

  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    const originalName = file.name;
    const ext = path.extname(originalName).toLowerCase();
    const baseName = sanitizeFileName(path.basename(originalName, ext));
    const uniqueName = `upload-${Date.now()}-${baseName}${ext || ".bin"}`;
    const docPath = path.join(DOCS_DIR, uniqueName);

    if (!fs.existsSync(DOCS_DIR)) {
      fs.mkdirSync(DOCS_DIR, { recursive: true });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    let extractedText = "";

    if (ext === ".md") {
      extractedText = buffer.toString("utf-8");
      fs.writeFileSync(docPath, buffer);
      doc = {
        name: originalName,
        category: "Upload",
        code: Math.floor(Math.random() * 900) + 100,
        status: "new",
        docFile: uniqueName,
      };
    } else if (
      file.type.startsWith("text/") ||
      ext === ".txt" ||
      ext === ".json"
    ) {
      extractedText = buffer.toString("utf-8");
      const baseName = path.basename(uniqueName, path.extname(uniqueName));
      let docFile: string;
      let docContent: string;
      if (ext === ".json") {
        // Keep JSON as-is (Block[] format or synthetic data)
        docFile = `${baseName}.json`;
        docContent = extractedText;
      } else {
        // Wrap plain text as markdown so the viewer renders it correctly
        docFile = `${baseName}.md`;
        docContent = `# ${originalName}\n\n${extractedText}`;
      }
      fs.writeFileSync(path.join(DOCS_DIR, docFile), docContent, "utf-8");
      doc = {
        name: originalName,
        category: "Upload",
        code: Math.floor(Math.random() * 900) + 100,
        status: "new",
        docFile,
      };
    } else {
      fs.writeFileSync(docPath, buffer);
      doc = {
        name: originalName,
        category: "Upload",
        code: Math.floor(Math.random() * 900) + 100,
        status: "new",
        docFile: uniqueName,
      };
    }

    vault.items.push(doc);
    writeStore(store);

    if (extractedText) {
      try {
        const backendUrl = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";
        await fetch(`${backendUrl}/api/redact/async`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            doc_id: doc.docFile,
            text: extractedText,
            max_iterations: 3,
            framework: "HIPAA",
          }),
        });
      } catch (err) {
        console.error("Failed to trigger async redaction", err);
      }
    }

    return NextResponse.json({
      item: doc,
      remainingUploads: vault.pendingUploads.length,
      totalItems: vault.items.length,
    });
  }

  doc =
    vault.pendingUploads.length > 0
      ? vault.pendingUploads.shift()!
      : randomRealDoc();

  vault.items.push(doc);
  writeStore(store);

  return NextResponse.json({
    item: doc,
    remainingUploads: vault.pendingUploads.length,
    totalItems: vault.items.length,
  });
}
