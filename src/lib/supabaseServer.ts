import type { PolygonRecord } from "@/types/polygon";

export function normalizeSupabaseRestUrl(raw?: string): string {
  const fallback = "https://jkdxmwewhjtrdnnomcfu.supabase.co/rest/v1";
  const base = (raw || fallback).trim().replace(/\/+$/, "");
  return base.endsWith("/rest/v1") ? base : `${base}/rest/v1`;
}

export const SUPABASE_BASE_URL = normalizeSupabaseRestUrl(
  process.env.NEXT_PUBLIC_SUPABASE_URL
);

export const SUPABASE_KEY = (
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_QnVoH3B86-77Atroq_W_TQ_yQfvcIJn"
).trim();

// Optional comma-separated read replicas for round-robin load balancing & failover
const REPLICA_URLS = (process.env.SUPABASE_READ_REPLICAS || "")
  .split(",")
  .map((u) => u.trim())
  .filter(Boolean)
  .map(normalizeSupabaseRestUrl);

const UPSTREAM_URLS = Array.from(new Set([SUPABASE_BASE_URL, ...REPLICA_URLS]));

interface UpstreamNodeState {
  url: string;
  role: "primary" | "replica";
  state: "CLOSED" | "OPEN";
  consecutiveFailures: number;
  cooldownUntil: number;
  totalRequests: number;
  totalFailures: number;
  lastLatencyMs: number | null;
}

const upstreamPool: UpstreamNodeState[] = UPSTREAM_URLS.map((url, idx) => ({
  url,
  role: idx === 0 ? "primary" : "replica",
  state: "CLOSED",
  consecutiveFailures: 0,
  cooldownUntil: 0,
  totalRequests: 0,
  totalFailures: 0,
  lastLatencyMs: null,
}));

let roundRobinIndex = 0;
const CIRCUIT_FAILURE_THRESHOLD = 3;
const CIRCUIT_COOLDOWN_MS = 20_000;

function pickUpstreamNode(): UpstreamNodeState {
  const now = Date.now();
  for (let i = 0; i < upstreamPool.length; i++) {
    const idx = (roundRobinIndex + i) % upstreamPool.length;
    const node = upstreamPool[idx];
    if (node.state === "OPEN" && now >= node.cooldownUntil) {
      node.state = "CLOSED";
      node.consecutiveFailures = 0;
    }
    if (node.state === "CLOSED") {
      roundRobinIndex = (idx + 1) % upstreamPool.length;
      return node;
    }
  }
  // All circuits open -> half-open attempt on primary
  return upstreamPool[0];
}

export function getUpstreamPoolStatus() {
  return {
    strategy:
      upstreamPool.length > 1
        ? "round-robin + circuit-breaker"
        : "single-primary + circuit-breaker + retry",
    nodes: upstreamPool.map((n) => ({
      host: new URL(n.url).hostname,
      role: n.role,
      circuitState: n.state,
      totalRequests: n.totalRequests,
      totalFailures: n.totalFailures,
      lastLatencyMs: n.lastLatencyMs,
    })),
  };
}

export const MAP_COLUMNS = [
  "polygon_id",
  "geometry_wkt",
  "centroid_x",
  "centroid_y",
  "owner_name",
  "bho_id",
  "field_label",
  "ground_truth",
  "crop_type",
  "confidence_mean",
  "confidence_median",
  "confidence_min",
  "google_maps_url",
].join(",");

export const LIGHT_COLUMNS = [
  "polygon_id",
  "centroid_x",
  "centroid_y",
  "owner_name",
  "bho_id",
  "field_label",
  "ground_truth",
  "crop_type",
  "confidence_mean",
  "confidence_median",
  "confidence_min",
  "google_maps_url",
].join(",");

export function getSupabaseHeaders(
  extra?: Record<string, string>
): Record<string, string> {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    "Content-Type": "application/json",
    Prefer: "return=representation",
    ...extra,
  };
}

export function parseContentRangeTotal(header: string | null): number | null {
  if (!header) return null;
  const slashIdx = header.indexOf("/");
  if (slashIdx === -1) return null;
  const rawTotal = header.slice(slashIdx + 1).trim();
  if (rawTotal === "*") return null;
  const parsed = Number(rawTotal);
  return Number.isFinite(parsed) ? parsed : null;
}

async function fetchFromNode(
  node: UpstreamNodeState,
  path: string,
  extraHeaders?: Record<string, string>
): Promise<{ data: PolygonRecord[]; totalCount: number | null }> {
  const t0 = performance.now();
  node.totalRequests += 1;

  try {
    const res = await fetch(`${node.url}${path}`, {
      headers: getSupabaseHeaders(extraHeaders),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const text = await res.text();
      if (
        res.status === 404 &&
        text.includes("PGRST205") &&
        path.startsWith("/Polygons")
      ) {
        const retry = await fetch(
          `${node.url}${path.replace("/Polygons", "/polygons")}`,
          {
            headers: getSupabaseHeaders(extraHeaders),
            cache: "no-store",
          }
        );
        if (retry.ok) {
          node.lastLatencyMs = Math.round(performance.now() - t0);
          node.consecutiveFailures = 0;
          return {
            data: (await retry.json()) as PolygonRecord[],
            totalCount: parseContentRangeTotal(
              retry.headers.get("content-range")
            ),
          };
        }
      }
      throw new Error(`Supabase API error (${res.status}): ${text}`);
    }

    node.lastLatencyMs = Math.round(performance.now() - t0);
    node.consecutiveFailures = 0;

    return {
      data: (await res.json()) as PolygonRecord[],
      totalCount: parseContentRangeTotal(res.headers.get("content-range")),
    };
  } catch (err) {
    node.totalFailures += 1;
    node.consecutiveFailures += 1;
    if (node.consecutiveFailures >= CIRCUIT_FAILURE_THRESHOLD) {
      node.state = "OPEN";
      node.cooldownUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
    }
    throw err;
  }
}

export async function fetchSupabaseRaw(
  path: string,
  extraHeaders?: Record<string, string>
): Promise<{ data: PolygonRecord[]; totalCount: number | null }> {
  const primaryCandidate = pickUpstreamNode();
  try {
    return await fetchFromNode(primaryCandidate, path, extraHeaders);
  } catch (firstErr) {
    // Failover retry on next node or brief backoff retry
    if (upstreamPool.length > 1) {
      const fallback = pickUpstreamNode();
      if (fallback !== primaryCandidate) {
        return fetchFromNode(fallback, path, extraHeaders);
      }
    }
    await new Promise((r) => setTimeout(r, 150));
    try {
      return await fetchFromNode(primaryCandidate, path, extraHeaders);
    } catch {
      throw firstErr;
    }
  }
}
