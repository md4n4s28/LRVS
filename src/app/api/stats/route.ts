import { NextResponse } from "next/server";
import { fetchSupabaseRaw } from "@/lib/supabaseServer";

interface PortalStatsResponse {
  totalCount: number;
  verifiedCount: number;
  crops: string[];
  avgConfidence: number;
  highConfCount: number;
  medConfCount: number;
  lowConfCount: number;
  sampleSize: number;
}

let statsCache: { value: PortalStatsResponse; ts: number } | null = null;
const STATS_TTL_MS = 60_000;

export async function GET() {
  try {
    if (statsCache && Date.now() - statsCache.ts < STATS_TTL_MS) {
      return NextResponse.json(statsCache.value, {
        headers: {
          "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
          "X-Cache": "HIT",
        },
      });
    }

    const [allRes, verifiedRes] = await Promise.all([
      fetchSupabaseRaw(
        `/Polygons?select=crop_type,confidence_mean,ground_truth&order=polygon_id.asc&limit=200&offset=0`,
        { Prefer: "count=exact" }
      ),
      fetchSupabaseRaw(
        `/Polygons?select=polygon_id&ground_truth=eq.true&limit=1`,
        { Prefer: "count=exact" }
      ),
    ]);

    const rows = allRes.data;
    const totalCount = allRes.totalCount ?? rows.length;
    const verifiedCount =
      verifiedRes.totalCount ??
      rows.filter((r) => r.ground_truth === true).length;

    const crops = Array.from(
      new Set(rows.map((r) => r.crop_type).filter(Boolean))
    ) as string[];

    const confs = rows
      .map((r) => r.confidence_mean)
      .filter((v): v is number => typeof v === "number");
    const avgConfidence =
      confs.length > 0
        ? (confs.reduce((a, b) => a + b, 0) / confs.length) * 100
        : 0;

    const value: PortalStatsResponse = {
      totalCount,
      verifiedCount,
      crops,
      avgConfidence,
      highConfCount: confs.filter((v) => v >= 0.6).length,
      medConfCount: confs.filter((v) => v >= 0.45 && v < 0.6).length,
      lowConfCount: confs.filter((v) => v < 0.45).length,
      sampleSize: rows.length,
    };

    statsCache = { value, ts: Date.now() };

    return NextResponse.json(value, {
      headers: {
        "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
        "X-Cache": "MISS",
      },
    });
  } catch (err) {
    console.error("/api/stats error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to compute stats" },
      { status: 500 }
    );
  }
}
