/**
 * Module-level redaction cache. Stores promises so results can be
 * pre-fetched on upload and consumed later on /core.
 *
 * Since Next.js App Router is an SPA, this Map persists across
 * client-side navigations within the same session.
 */

export interface ManifestEntry {
  original: string;
  redacted: string;
  category?: string;
  reasoning?: string;
}

export interface RedactionResult {
  original_text: string;
  redacted_text: string | null;
  redaction_manifest: ManifestEntry[];
  privacy_score: number | null;
  utility_score: number | null;
  combined_score: number | null;
  converged: boolean;
  iteration: number;
}

const cache = new Map<string, Promise<RedactionResult | null>>();

async function doRedact(text: string, framework = "HIPAA", maxIterations = 3): Promise<RedactionResult | null> {
  console.log(`[redactionCache] Health check...`);
  try {
    const healthRes = await fetch("/api/health", { signal: AbortSignal.timeout(5000) });
    if (!healthRes.ok) {
      console.warn("[redactionCache] Backend not healthy, status:", healthRes.status);
      return null;
    }
    console.log("[redactionCache] Backend healthy, sending redaction request...");
  } catch (e) {
    console.warn("[redactionCache] Health check failed:", (e as Error).message);
    return null;
  }

  try {
    const res = await fetch("/api/redact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, max_iterations: maxIterations, framework }),
      signal: AbortSignal.timeout(120_000),
    });

    if (!res.ok) {
      console.error("[redactionCache] Redaction request failed, status:", res.status);
      return null;
    }

    const data: RedactionResult = await res.json();
    console.log(
      "[redactionCache] Redaction complete:",
      data.redaction_manifest?.length ?? 0, "manifest entries,",
      "converged:", data.converged,
      "iteration:", data.iteration,
      "scores: P=", data.privacy_score, "U=", data.utility_score, "Q=", data.combined_score
    );
    return data;
  } catch (e) {
    console.error("[redactionCache] Redaction request error:", (e as Error).message);
    return null;
  }
}

/**
 * Fire-and-forget: starts a redaction and stores the promise in cache.
 */
export function startRedaction(key: string, text: string, framework = "HIPAA", maxIterations = 3): void {
  console.log(`[redactionCache] Starting redaction for key="${key}", text length=${text.length}`);
  const promise = doRedact(text, framework, maxIterations);
  cache.set(key, promise);
}

/**
 * Get a cached redaction promise. Returns undefined if no entry exists.
 */
export function getRedaction(key: string): Promise<RedactionResult | null> | undefined {
  const hit = cache.get(key);
  console.log(`[redactionCache] getRedaction("${key}"):`, hit ? "found" : "miss");
  return hit;
}

/**
 * Clear a specific cache entry.
 */
export function clearRedaction(key: string): void {
  cache.delete(key);
}
