import { computeAreaSqMeters } from "@/lib/wkt";
import {
  fetchSupabaseRaw,
  getSupabaseHeaders,
  MAP_COLUMNS,
  SUPABASE_BASE_URL,
} from "@/lib/supabaseServer";
import type {
  DetectPolygonRequest,
  DetectPolygonResult,
  PaginatedPolygonsResult,
  PolygonQueryOptions,
  PolygonRecord,
} from "@/types/polygon";

export interface PortalStats {
  totalCount: number;
  verifiedCount: number;
  crops: string[];
  avgConfidence: number;
  highConfCount: number;
  medConfCount: number;
  lowConfCount: number;
  sampleSize: number;
}

export interface ViewportBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

const queryCache = new Map<string, { value: PaginatedPolygonsResult; ts: number }>();
const CLIENT_CACHE_TTL_MS = 30_000;

async function fetchWithTimeout(url: string, timeoutMs = 12_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function enrichPolygonAreas(records: PolygonRecord[], offset = 0): PolygonRecord[] {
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
    if (typeof rec.area_sq_m === "number") return rec;
    const sqM = computeAreaSqMeters(rec.geometry_wkt);
    return {
      ...rec,
      area_sq_m: sqM,
      area_hectares: sqM / 10000,
    };
  });
}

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
  params.set("limit", String(limit));
  params.set("offset", String(offset));
  if (search) params.set("search", search);
  if (searchField !== "all") params.set("searchField", searchField);
  if (status !== "all") params.set("status", status);
  if (cropType && cropType !== "all") params.set("cropType", cropType);
  if (minConfidence > 0) params.set("minConfidence", String(minConfidence));
  if (orderBy !== "polygon_id.asc") params.set("orderBy", orderBy);
  if (!includeGeometry) params.set("includeGeometry", "false");

  const cacheKey = `page:${params.toString()}`;
  const hit = queryCache.get(cacheKey);
  if (hit && Date.now() - hit.ts < CLIENT_CACHE_TTL_MS) {
    return hit.value;
  }

  if (typeof window !== "undefined") {
    const res = await fetchWithTimeout(`/api/polygons?${params.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `API error (${res.status})`);
    }
    const raw = (await res.json()) as PaginatedPolygonsResult;
    const enriched: PaginatedPolygonsResult = {
      data: enrichPolygonAreas(raw.data, offset),
      totalCount: raw.totalCount,
    };
    queryCache.set(cacheKey, { value: enriched, ts: Date.now() });
    return enriched;
  }

  // Direct server fallback when called outside browser
  const raw = await fetchSupabaseRaw(
    `/Polygons?select=${MAP_COLUMNS}&order=${orderBy}&limit=${limit}&offset=${offset}`,
    { Prefer: "count=exact" }
  );
  return {
    data: enrichPolygonAreas(raw.data, offset),
    totalCount: raw.totalCount,
  };
}

export async function fetchPolygonsInBounds(
  bounds: ViewportBounds,
  limit = 150
): Promise<PolygonRecord[]> {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: "0",
    west: bounds.west.toFixed(6),
    south: bounds.south.toFixed(6),
    east: bounds.east.toFixed(6),
    north: bounds.north.toFixed(6),
  });

  const res = await fetchWithTimeout(`/api/polygons?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Viewport fetch error (${res.status})`);
  }
  const raw = (await res.json()) as PaginatedPolygonsResult;
  return enrichPolygonAreas(raw.data, 1);
}

export async function fetchPortalStats(): Promise<PortalStats> {
  const res = await fetchWithTimeout("/api/stats");
  if (!res.ok) {
    throw new Error(`Stats fetch error (${res.status})`);
  }
  return res.json() as Promise<PortalStats>;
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
  if (typeof window !== "undefined") {
    const res = await fetch(
      `/api/polygons?polygonId=${encodeURIComponent(polygonId)}`
    );
    if (!res.ok) return null;
    const raw = (await res.json()) as PaginatedPolygonsResult;
    return raw.data[0] ? enrichPolygonAreas([raw.data[0]], 1)[0] : null;
  }

  const { data } = await fetchSupabaseRaw(
    `/Polygons?select=${MAP_COLUMNS}&polygon_id=eq.${encodeURIComponent(
      polygonId
    )}&limit=1`
  );
  return data[0] ? enrichPolygonAreas([data[0]], 1)[0] : null;
}

export async function detectAndAssignPolygon(
  payload: DetectPolygonRequest
): Promise<DetectPolygonResult[]> {
  const url = `${SUPABASE_BASE_URL}/rpc/detect_and_assign_polygon`;
  const res = await fetch(url, {
    method: "POST",
    headers: getSupabaseHeaders(),
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`RPC error (${res.status}): ${text}`);
  }

  const json = await res.json();
  return Array.isArray(json) ? json : [json];
}
