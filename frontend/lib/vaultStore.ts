import fs from "fs";
import path from "path";

export interface ManifestEntry {
  original: string;
  redacted: string;
  category: string;
}

export interface DocItem {
  name: string;
  category: string;
  code: number;
  status: "secured" | "unsecured" | "compromised" | "new";
  docFile?: string;
  redactedText?: string;
  redactionManifest?: ManifestEntry[];
}

export interface Vault {
  name: string;
  code: number;
  items: DocItem[];
  pendingUploads: DocItem[];
}

export interface VaultStore {
  vaults: Record<string, Vault>;
}

const DATA_PATH = path.join(process.cwd(), "data", "vaults.json");

export function readStore(): VaultStore {
  const raw = fs.readFileSync(DATA_PATH, "utf-8");
  return JSON.parse(raw);
}

export function writeStore(store: VaultStore): void {
  fs.writeFileSync(DATA_PATH, JSON.stringify(store, null, 2), "utf-8");
}
