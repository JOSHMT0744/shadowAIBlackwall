import { DocItem, readStore, writeStore } from "@/lib/vaultStore";
import fs from "fs";
import { NextResponse } from "next/server";
import path from "path";

const DOC_PREFIXES = [
  "PATIENT",
  "CLINICAL",
  "MEDICAL",
  "SURGICAL",
  "DIAGNOSTIC",
  "EMERGENCY",
  "LABORATORY",
  "RADIOLOGY",
  "PATHOLOGY",
  "CARDIAC",
];

const DOC_TYPES = [
  "DISCHARGE SUMMARY",
  "EVALUATION REPORT",
  "ASSESSMENT FORM",
  "SCREENING PANEL",
  "PROCEDURE LOG",
  "FUNCTION TEST",
  "IMAGING REQUEST",
  "CONSENT FORM",
  "TREATMENT PLAN",
  "EXAMINATION REPORT",
  "BIOPSY RESULTS",
  "CLEARANCE RECORD",
];

const DOC_CATEGORIES = [
  "Discharge",
  "Hematology",
  "Radiology",
  "Consent",
  "Pathology",
  "Pharmacy",
  "Emergency",
  "Immunization",
  "Imaging",
  "Cardiology",
  "Oncology",
  "Neurology",
  "Hepatology",
  "Dermatology",
  "Pulmonary",
  "Nephrology",
  "Genetics",
  "Nutrition",
  "Forensic",
  "Audiology",
];

const DOCS_DIR = path.join(process.cwd(), "public", "docs");

function randomDoc(name?: string): DocItem {
  const prefix = DOC_PREFIXES[Math.floor(Math.random() * DOC_PREFIXES.length)];
  const type = DOC_TYPES[Math.floor(Math.random() * DOC_TYPES.length)];
  const category =
    DOC_CATEGORIES[Math.floor(Math.random() * DOC_CATEGORIES.length)];
  return {
    name: name ?? `${prefix} ${type}`,
    category,
    code: Math.floor(Math.random() * 900) + 100,
    status: "new",
  };
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "upload";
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
      const docContent =
        ext === ".json"
          ? extractedText
          : JSON.stringify([
              { type: "title", text: originalName },
              { type: "p", text: extractedText },
            ]);
      const jsonName = `${path.basename(uniqueName, path.extname(uniqueName))}.json`;
      fs.writeFileSync(path.join(DOCS_DIR, jsonName), docContent, "utf-8");
      doc = {
        name: originalName,
        category: "Upload",
        code: Math.floor(Math.random() * 900) + 100,
        status: "new",
        docFile: jsonName,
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
        await fetch("http://127.0.0.1:8000/api/redact/async", {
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
      : randomDoc();

  vault.items.push(doc);
  writeStore(store);

  return NextResponse.json({
    item: doc,
    remainingUploads: vault.pendingUploads.length,
    totalItems: vault.items.length,
  });
}
