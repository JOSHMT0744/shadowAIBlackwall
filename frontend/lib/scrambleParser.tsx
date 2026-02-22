import React from "react";
import ScrambleSpan from "@/components/ScrambleSpan";

export type Block =
  | { type: "title"; text: string }
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "p"; text: string }
  | { type: "list"; items: string[] };

export function parseBoldSegment(
  text: string,
  keyPrefix: string
): React.ReactNode[] {
  return text.split(/(\*\*.*?\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong
        key={`${keyPrefix}-b${i}`}
        className="font-semibold text-neutral-50"
      >
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    )
  );
}

export function mergeAdjacentScrambles(segments: string[]): string[] {
  const merged: string[] = [];
  let i = 0;
  while (i < segments.length) {
    if (segments[i].startsWith("{{") && segments[i].endsWith("}}")) {
      let combined = segments[i].slice(2, -2);
      while (
        i + 2 < segments.length &&
        /^\s+$/.test(segments[i + 1]) &&
        segments[i + 2].startsWith("{{") &&
        segments[i + 2].endsWith("}}")
      ) {
        combined += segments[i + 1] + segments[i + 2].slice(2, -2);
        i += 2;
      }
      merged.push(`{{${combined}}}`);
    } else {
      merged.push(segments[i]);
    }
    i++;
  }
  return merged;
}

export function parseText(
  text: string,
  keyPrefix: string,
  resetKey: number,
  scrambleActive: boolean,
  abstractions: Record<string, string>,
  exposed?: boolean,
  settled?: boolean
): React.ReactNode[] {
  const rawSegments = text.split(/({{.*?}})/g);
  const segments = mergeAdjacentScrambles(rawSegments);

  const nodes: React.ReactNode[] = [];
  segments.forEach((seg, i) => {
    if (seg.startsWith("{{") && seg.endsWith("}}")) {
      const phrase = seg.slice(2, -2);
      const abs = abstractions[phrase] ?? phrase;
      nodes.push(
        <ScrambleSpan
          key={`${keyPrefix}-s${i}-${resetKey}`}
          original={phrase}
          abstraction={abs}
          active={scrambleActive}
          exposed={exposed}
          settled={settled}
        />
      );
    } else {
      nodes.push(...parseBoldSegment(seg, `${keyPrefix}-${i}`));
    }
  });
  return nodes;
}

export function renderBlock(
  block: Block,
  i: number,
  resetKey: number,
  scrambleActive: boolean,
  abstractions: Record<string, string>,
  exposed?: boolean,
  settled?: boolean
) {
  switch (block.type) {
    case "title":
      return (
        <h1
          key={i}
          className="text-[2.25rem] leading-tight font-bold text-neutral-100 mb-6"
        >
          {parseText(block.text, `t${i}`, resetKey, scrambleActive, abstractions, exposed, settled)}
        </h1>
      );
    case "h2":
      return (
        <h2
          key={i}
          className="text-2xl font-semibold text-neutral-100 mt-10 mb-3"
        >
          {parseText(block.text, `h2${i}`, resetKey, scrambleActive, abstractions, exposed, settled)}
        </h2>
      );
    case "h3":
      return (
        <h3
          key={i}
          className="text-lg font-semibold text-neutral-100 mt-7 mb-2"
        >
          {parseText(block.text, `h3${i}`, resetKey, scrambleActive, abstractions, exposed, settled)}
        </h3>
      );
    case "p":
      return (
        <p
          key={i}
          className="text-[0.95rem] leading-relaxed text-neutral-400 mb-4"
        >
          {parseText(block.text, `p${i}`, resetKey, scrambleActive, abstractions, exposed, settled)}
        </p>
      );
    case "list":
      return (
        <ul key={i} className="list-disc pl-6 mb-4 space-y-2">
          {block.items.map((item, j) => (
            <li
              key={j}
              className="text-[0.95rem] leading-relaxed text-neutral-400"
            >
              {parseText(item, `l${i}-${j}`, resetKey, scrambleActive, abstractions, exposed, settled)}
            </li>
          ))}
        </ul>
      );
  }
}

/**
 * Convert raw markdown text into Block[] for the scramble animation system.
 */
export function markdownToBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  const lines = markdown.split("\n");
  let currentList: string[] | null = null;

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) {
      if (currentList) {
        blocks.push({ type: "list", items: currentList });
        currentList = null;
      }
      continue;
    }

    if (trimmed.startsWith("### ")) {
      if (currentList) { blocks.push({ type: "list", items: currentList }); currentList = null; }
      blocks.push({ type: "h3", text: trimmed.slice(4) });
    } else if (trimmed.startsWith("## ")) {
      if (currentList) { blocks.push({ type: "list", items: currentList }); currentList = null; }
      blocks.push({ type: "h2", text: trimmed.slice(3) });
    } else if (trimmed.startsWith("# ")) {
      if (currentList) { blocks.push({ type: "list", items: currentList }); currentList = null; }
      blocks.push({ type: "title", text: trimmed.slice(2) });
    } else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      if (!currentList) currentList = [];
      currentList.push(trimmed.slice(2));
    } else if (/^\d+\.\s/.test(trimmed)) {
      if (!currentList) currentList = [];
      currentList.push(trimmed.replace(/^\d+\.\s/, ""));
    } else {
      if (currentList) { blocks.push({ type: "list", items: currentList }); currentList = null; }
      blocks.push({ type: "p", text: trimmed });
    }
  }

  if (currentList) {
    blocks.push({ type: "list", items: currentList });
  }

  return blocks;
}

export interface ManifestEntry {
  original: string;
  redacted: string;
  category?: string;
}

/**
 * Strip {{}} markers from block text, returning raw text.
 */
function stripMarkers(text: string): string {
  return text.replace(/\{\{(.*?)\}\}/g, "$1");
}

/**
 * Flatten Block[] into a single plain-text string (no markers, no markdown bold).
 */
export function blocksToPlainText(blocks: Block[]): string {
  const lines: string[] = [];
  for (const block of blocks) {
    switch (block.type) {
      case "title":
      case "h2":
      case "h3":
      case "p":
        lines.push(stripMarkers(block.text).replace(/\*\*/g, ""));
        break;
      case "list":
        for (const item of block.items) {
          lines.push(stripMarkers(item).replace(/\*\*/g, ""));
        }
        break;
    }
  }
  return lines.join("\n");
}

/**
 * Wrap occurrences of manifest originals with {{}} markers inside a text string.
 */
function markText(text: string, sorted: ManifestEntry[]): string {
  let result = text;
  for (const entry of sorted) {
    if (!entry.original) continue;
    const escaped = entry.original.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result.replace(new RegExp(escaped, "g"), `{{${entry.original}}}`);
  }
  return result;
}

/**
 * Apply a redaction manifest to blocks: wrap each found original with {{}} markers.
 */
export function markBlocksWithManifest(blocks: Block[], manifest: ManifestEntry[]): Block[] {
  const sorted = [...manifest].sort((a, b) => b.original.length - a.original.length);

  return blocks.map((block) => {
    switch (block.type) {
      case "title":
      case "h2":
      case "h3":
      case "p":
        return { ...block, text: markText(stripMarkers(block.text), sorted) };
      case "list":
        return { ...block, items: block.items.map((item) => markText(stripMarkers(item), sorted)) };
    }
  });
}

/**
 * Build an abstractions map from a redaction manifest.
 */
export function manifestToAbstractions(manifest: ManifestEntry[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const entry of manifest) {
    if (entry.original && entry.redacted) {
      map[entry.original] = entry.redacted;
    }
  }
  return map;
}
