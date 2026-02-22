import React from "react";
import ScrambleSpan from "@/components/ScrambleSpan";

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

/**
 * Parse a text string, replacing {{keyword}} with ScrambleSpan components.
 * The abstractions map provides original -> replacement mappings.
 */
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

/**
 * Given original document text and a redaction manifest, wrap each "original"
 * substring with {{original}} markers so parseText can animate them.
 */
export function markSubstitutions(
  text: string,
  manifest: { original: string; redacted: string }[]
): string {
  const sorted = [...manifest].sort(
    (a, b) => b.original.length - a.original.length
  );
  let result = text;
  for (const entry of sorted) {
    if (!entry.original) continue;
    const escaped = entry.original.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result.replace(new RegExp(escaped, "g"), `{{${entry.original}}}`);
  }
  return result;
}
