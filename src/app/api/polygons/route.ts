import { NextRequest, NextResponse } from "next/server";
import {
  fetchSupabaseRaw,
  LIGHT_COLUMNS,
  MAP_COLUMNS,
} from "@/lib/supabaseServer";
import type { PaginatedPolygonsResult } from "@/types/polygon";

const serverCache = new Map<
  string,
  { payload: PaginatedPolygonsResult; ts: number }
>();
const inflightRequests = new Map<string, Promise<PaginatedPolygonsResult>>();
const CACHE_TTL_MS = 30_000;

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const polygonId = sp.get("polygonId")?.trim();

    if (polygonId) {
      const cacheKey = `single:${polygonId}`;
      const hit = serverCache.get(cacheKey);
      if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
        return NextResponse.json(hit.payload, {
          headers: {
            "Cache-Control":
              "public, s-maxage=60, stale-while-revalidate=300",
            "X-Cache": "HIT",
          },
        });
      }

      const res = await fetchSupabaseRaw(
        `/Polygons?select=${MAP_COLUMNS}&polygon_id=eq.${encodeURIComponent(
          polygonId
        )}&limit=1`
      );
      const payload: PaginatedPolygonsResult = {
        data: res.data,
        totalCount: res.data.length,
      };
      serverCache.set(cacheKey, { payload, ts: Date.now() });
      return NextResponse.json(payload, {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
          "X-Cache": "MISS",
        },
      });
    }

    const limit = Math.min(500, Math.max(1, Number(sp.get("limit") || 60)));
    const offset = Math.max(0, Number(sp.get("offset") || 0));
    const search = (sp.get("search") || "").trim().replace(/[(),]/g, "");
    const searchField = sp.get("searchField") || "all";
    const status = sp.get("status") || "all";
    const cropType = sp.get("cropType") || "all";
    const minConfidence = Number(sp.get("minConfidence") || 0);
    const orderBy = sp.get("orderBy") || "polygon_id.asc";
    const includeGeometry = sp.get("includeGeometry") !== "false";

    // Optional spatial bounding box parameters
    const west = sp.get("west");
    const south = sp.get("south");
    const east = sp.get("east");
    const north = sp.get("north");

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

    if (west && south && east && north) {
      const w = Number(west);
      const s = Number(south);
      const e = Number(east);
      const n = Number(north);
      if (
        Number.isFinite(w) &&
        Number.isFinite(s) &&
        Number.isFinite(e) &&
        Number.isFinite(n)
      ) {
        params.append("centroid_x", `gte.${w}`);
        params.append("centroid_x", `lte.${e}`);
        params.append("centroid_y", `gte.${s}`);
        params.append("centroid_y", `lte.${n}`);
      }
    }

    if (search) {
      switch (searchField) {
        case "polygonId":
          params.set("polygon_id", `ilike.*${search}*`);
          break;
        case "bhoId":
          params.set("bho_id", `ilike.*${search}*`);
          break;
        case "ownerName":
          params.set("owner_name", `ilike.*${search}*`);
          break;
        case "cropType":
          params.set("crop_type", `ilike.*${search}*`);
          break;
        default:
          params.set(
            "or",
            `(polygon_id.ilike.*${search}*,owner_name.ilike.*${search}*,bho_id.ilike.*${search}*,crop_type.ilike.*${search}*)`
          );
          break;
      }
    }

    const queryPath = `/Polygons?${params.toString()}`;
    const hit = serverCache.get(queryPath);
    if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
      return NextResponse.json(hit.payload, {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
          "X-Cache": "HIT",
        },
      });
    }

    let pending = inflightRequests.get(queryPath);
    if (!pending) {
      pending = fetchSupabaseRaw(queryPath, { Prefer: "count=exact" })
        .then(({ data, totalCount }) => {
          const resPayload: PaginatedPolygonsResult = { data, totalCount };
          serverCache.set(queryPath, { payload: resPayload, ts: Date.now() });
          return resPayload;
        })
        .finally(() => {
          inflightRequests.delete(queryPath);
        });
      inflightRequests.set(queryPath, pending);
    }

    const payload = await pending;

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        "X-Cache": "MISS",
      },
    });
  } catch (err) {
    console.error("/api/polygons error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to fetch polygons",
      },
      { status: 500 }
    );
  }
}
