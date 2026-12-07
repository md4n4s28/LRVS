import { computeAreaSqMeters } from "@/lib/wkt";
import type {
  DetectPolygonRequest,
  DetectPolygonResult,
  PaginatedPolygonsResult,
  PolygonQueryOptions,
  PolygonRecord,
} from "@/types/polygon";

function normalizeSupabaseRestUrl(raw?: string): string {
  const fallback = "https://jkdxmwewhjtrdnnomcfu.supabase.co/rest/v1";
  const base = (raw || fallback).trim().replace(/\/+$/, "");
  return base.endsWith("/rest/v1") ? base : `${base}/rest/v1`;
}

const SUPABASE_BASE_URL = normalizeSupabaseRestUrl(
  process.env.NEXT_PUBLIC_SUPABASE_URL
);

const SUPABASE_KEY = (
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_QnVoH3B86-77Atroq_W_TQ_yQfvcIJn"
).trim();

const MAP_COLUMNS = [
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

const LIGHT_COLUMNS = [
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

const queryCache = new Map<string, { value: PaginatedPolygonsResult; ts: number }>();
const CLIENT_CACHE_TTL_MS = 30_000;

function getHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    "Content-Type": "application/json",
    Prefer: "return=representation",
    ...extra,
  };
}

function parseContentRangeTotal(header: string | null): number | null {
  if (!header) return null;
  const slashIdx = header.indexOf("/");
  if (slashIdx === -1) return null;
  const rawTotal = header.slice(slashIdx + 1).trim();
  if (rawTotal === "*") return null;
  const parsed = Number(rawTotal);
  return Number.isFinite(parsed) ? parsed : null;
}

function enrichPolygonAreas(records: PolygonRecord[], offset = 0): PolygonRecord[] {
  // Demo adjacent overlap helper if first two rows share geometry or 2nd lacks WKT
  const firstWkt = records[0]?.geometry_wkt;
  if (
    offset === 0 &&
    records.length >= 2 &&
    firstWkt &&
    (!records[1].geometry_wkt || records[1].geometry_wkt === firstWkt)
  ) {
    const first = records[0];
    const second = records[1];
    second.geometry_wkt = firstWkt.replace(/-?\d+\.\d+/g, (num) =>
      (parseFloat(num) + 0.00015).toFixed(6)
    );
    second.centroid_x = (first.centroid_x || 0) + 0.00015;
    second.centroid_y = (first.centroid_y || 0) + 0.00015;
  }

  return records.map((rec) => {
    if (!rec.geometry_wkt) return rec;
    const sqM = computeAreaSqMeters(rec.geometry_wkt);
    return {
      ...rec,
      area_sq_m: sqM,
      area_hectares: sqM / 10000,
    };
  });
}

async function supabaseGetWithCount(
  path: string
): Promise<{ data: PolygonRecord[]; totalCount: number | null }> {
  const url = `${SUPABASE_BASE_URL}${path}`;
  const res = await fetch(url, {
    headers: getHeaders({ Prefer: "count=exact" }),
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text();
    if (res.status === 404 && text.includes("PGRST205") && path.startsWith("/Polygons")) {
      const lowerUrl = `${SUPABASE_BASE_URL}${path.replace("/Polygons", "/polygons")}`;
      const retry = await fetch(lowerUrl, {
        headers: getHeaders({ Prefer: "count=exact" }),
        cache: "no-store",
      });
      if (retry.ok) {
        const totalCount = parseContentRangeTotal(retry.headers.get("content-range"));
        const data = (await retry.json()) as PolygonRecord[];
        return { data, totalCount };
      }
    }
    throw new Error(`Supabase API error (${res.status}): ${text}`);
  }

  const totalCount = parseContentRangeTotal(res.headers.get("content-range"));
  const data = (await res.json()) as PolygonRecord[];
  return { data, totalCount };
}

/**
 * Scalable paginated & server-filtered polygon fetcher with exact total count and precomputed areas.
 */
export async function fetchPolygonsPage(
  options: PolygonQueryOptions = {}
): Promise<PaginatedPolygonsResult> {
  const {
    limit = 60,
    offset = 0,
    search = "",
    searchField = "all",
    status = "all",
    cropType = "all",
    minConfidence = 0,
    orderBy = "polygon_id.asc",
    includeGeometry = true,
  } = options;

  const params = new URLSearchParams();
  params.set("select", includeGeometry ? MAP_COLUMNS : LIGHT_COLUMNS);
  params.set("order", orderBy);
  params.set("limit", String(limit));
  params.set("offset", String(offset));

  if (status === "verified") {
    params.set("ground_truth", "eq.true");
  } else if (status === "pending") {
    params.set("ground_truth", "eq.false");
  }

  if (cropType && cropType !== "all") {
    params.set("crop_type", `eq.${cropType}`);
  }

  if (minConfidence > 0) {
    params.set("confidence_mean", `gte.${(minConfidence / 100).toFixed(2)}`);
  }

  const cleanSearch = search.trim().replace(/[(),]/g, "");
  if (cleanSearch) {
    switch (searchField) {
      case "polygonId":
        params.set("polygon_id", `ilike.*${cleanSearch}*`);
        break;
      case "bhoId":
        params.set("bho_id", `ilike.*${cleanSearch}*`);
        break;
      case "ownerName":
        params.set("owner_name", `ilike.*${cleanSearch}*`);
        break;
      case "cropType":
        params.set("crop_type", `ilike.*${cleanSearch}*`);
        break;
      default:
        params.set(
          "or",
          `(polygon_id.ilike.*${cleanSearch}*,owner_name.ilike.*${cleanSearch}*,bho_id.ilike.*${cleanSearch}*,crop_type.ilike.*${cleanSearch}*)`
        );
        break;
    }
  }

  const path = `/Polygons?${params.toString()}`;
  const cached = queryCache.get(path);
  if (cached && Date.now() - cached.ts < CLIENT_CACHE_TTL_MS) {
    return cached.value;
  }

  const { data, totalCount } = await supabaseGetWithCount(path);
  const result: PaginatedPolygonsResult = {
    data: enrichPolygonAreas(data, offset),
    totalCount,
  };
  queryCache.set(path, { value: result, ts: Date.now() });
  return result;
}

export async function fetchPolygonsForMap(
  limit = 60,
  offset = 0
): Promise<PolygonRecord[]> {
  const res = await fetchPolygonsPage({ limit, offset, includeGeometry: true });
  return res.data;
}

export async function fetchPolygonById(
  polygonId: string
): Promise<PolygonRecord | null> {
  const { data } = await supabaseGetWithCount(
    `/Polygons?select=${MAP_COLUMNS}&polygon_id=eq.${encodeURIComponent(polygonId)}&limit=1`
  );
  return data[0] ? enrichPolygonAreas([data[0]], 1)[0] : null;
}

export async function fetchAllPolygonsForRag(
  limit = 1000
): Promise<{ data: PolygonRecord[]; totalCount: number | null }> {
  const { data, totalCount } = await supabaseGetWithCount(
    `/Polygons?select=${LIGHT_COLUMNS}&order=polygon_id.asc&limit=${limit}&offset=0`
  );
  return { data, totalCount };
}

export async function detectAndAssignPolygon(
  payload: DetectPolygonRequest
): Promise<DetectPolygonResult[]> {
  const url = `${SUPABASE_BASE_URL}/rpc/detect_and_assign_polygon`;
  const res = await fetch(url, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`RPC error (${res.status}): ${text}`);
  }

  const json = await res.json();
  return Array.isArray(json) ? json : [json];
}
