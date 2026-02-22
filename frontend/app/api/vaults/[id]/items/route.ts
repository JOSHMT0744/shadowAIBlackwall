import { NextResponse } from "next/server";
import { readStore, writeStore, DocItem } from "@/lib/vaultStore";

const DOC_PREFIXES = [
  "PATIENT", "CLINICAL", "MEDICAL", "SURGICAL", "DIAGNOSTIC",
  "EMERGENCY", "LABORATORY", "RADIOLOGY", "PATHOLOGY", "CARDIAC",
];

const DOC_TYPES = [
  "DISCHARGE SUMMARY", "EVALUATION REPORT", "ASSESSMENT FORM",
  "SCREENING PANEL", "PROCEDURE LOG", "FUNCTION TEST",
  "IMAGING REQUEST", "CONSENT FORM", "TREATMENT PLAN",
  "EXAMINATION REPORT", "BIOPSY RESULTS", "CLEARANCE RECORD",
];

const DOC_CATEGORIES = [
  "Discharge", "Hematology", "Radiology", "Consent", "Pathology",
  "Pharmacy", "Emergency", "Immunization", "Imaging", "Cardiology",
  "Oncology", "Neurology", "Hepatology", "Dermatology", "Pulmonary",
  "Nephrology", "Genetics", "Nutrition", "Forensic", "Audiology",
];

function randomDoc(): DocItem {
  const prefix = DOC_PREFIXES[Math.floor(Math.random() * DOC_PREFIXES.length)];
  const type = DOC_TYPES[Math.floor(Math.random() * DOC_TYPES.length)];
  const category = DOC_CATEGORIES[Math.floor(Math.random() * DOC_CATEGORIES.length)];
  return {
    name: `${prefix} ${type}`,
    category,
    code: Math.floor(Math.random() * 900) + 100,
    status: "new",
  };
}

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const store = readStore();
  const vault = store.vaults[id];

  if (!vault) {
    return NextResponse.json({ error: "Vault not found" }, { status: 404 });
  }

  const doc: DocItem =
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
