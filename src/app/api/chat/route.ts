import { NextRequest, NextResponse } from "next/server";
import { fetchAllPolygonsForRag } from "@/lib/supabase";
import type { PolygonRecord } from "@/types/polygon";

interface CachedPolygons {
  data: PolygonRecord[];
  totalCount: number | null;
  fetchedAt: number;
}

let cache: CachedPolygons | null = null;
const CACHE_TTL_MS = 60_000;

const FIELD_WEIGHTS = {
  polygon_id_exact: 25,
  polygon_id_partial: 10,
  bho_id_exact: 22,
  bho_id_partial: 9,
  owner_name_exact: 15,
  owner_name_partial: 7,
  crop_type: 6,
  field_label: 4,
  ground_truth: 5,
  confidence_multiplier: 2,
};

async function getPolygons(): Promise<{
  data: PolygonRecord[];
  totalCount: number | null;
}> {
  if (cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) {
    return { data: cache.data, totalCount: cache.totalCount };
  }
  const { data, totalCount } = await fetchAllPolygonsForRag(1000);
  cache = { data, totalCount, fetchedAt: Date.now() };
  return { data, totalCount };
}

const STOP_WORDS = new Set([
  "show",
  "me",
  "all",
  "the",
  "find",
  "what",
  "is",
  "are",
  "there",
  "fields",
  "field",
  "polygons",
  "polygon",
  "with",
  "for",
  "who",
  "owns",
  "owner",
  "of",
  "in",
  "tell",
  "about",
  "give",
  "details",
  "please",
  "hai",
  "kya",
  "ka",
  "ki",
  "ke",
  "kiska",
  "dikhao",
  "batao",
]);

function scorePolygon(
  record: PolygonRecord,
  tokens: string[],
  rawLower: string
): { score: number; reasons: string[] } {
  let score = 0;
  const reasons = new Set<string>();

  const pid = (record.polygon_id || "").toLowerCase();
  const bho = (record.bho_id || "").toLowerCase();
  const owner = (record.owner_name || "").toLowerCase();
  const crop = (record.crop_type || "").toLowerCase();
  const label = (record.field_label || "").toLowerCase();

  if (pid && rawLower.includes(pid)) {
    score += FIELD_WEIGHTS.polygon_id_exact;
    reasons.add(`ID Exact (×${FIELD_WEIGHTS.polygon_id_exact})`);
  }
  if (bho && rawLower.includes(bho)) {
    score += FIELD_WEIGHTS.bho_id_exact;
    reasons.add(`Bhoomi Exact (×${FIELD_WEIGHTS.bho_id_exact})`);
  }
  if (owner && rawLower.includes(owner)) {
    score += FIELD_WEIGHTS.owner_name_exact;
    reasons.add(`Owner Exact (×${FIELD_WEIGHTS.owner_name_exact})`);
  }

  for (const token of tokens) {
    if (pid.includes(token)) {
      score += FIELD_WEIGHTS.polygon_id_partial;
      reasons.add(`Polygon ID (×${FIELD_WEIGHTS.polygon_id_partial})`);
    }
    if (bho.includes(token)) {
      score += FIELD_WEIGHTS.bho_id_partial;
      reasons.add(`Bhoomi ID (×${FIELD_WEIGHTS.bho_id_partial})`);
    }
    if (owner.includes(token)) {
      score += FIELD_WEIGHTS.owner_name_partial;
      reasons.add(`Owner (×${FIELD_WEIGHTS.owner_name_partial})`);
    }
    if (crop.includes(token)) {
      score += FIELD_WEIGHTS.crop_type;
      reasons.add(`Crop (×${FIELD_WEIGHTS.crop_type})`);
    }
    if (label.includes(token)) {
      score += FIELD_WEIGHTS.field_label;
      reasons.add(`Label (×${FIELD_WEIGHTS.field_label})`);
    }

    if (
      (token === "verified" || token === "truth" || token === "satyapit") &&
      record.ground_truth === true
    ) {
      score += FIELD_WEIGHTS.ground_truth;
      reasons.add(`Verified (×${FIELD_WEIGHTS.ground_truth})`);
    }
    if (
      (token === "unverified" || token === "pending" || token === "lambit") &&
      record.ground_truth !== true
    ) {
      score += FIELD_WEIGHTS.ground_truth;
      reasons.add(`Pending (×${FIELD_WEIGHTS.ground_truth})`);
    }
  }

  if (score > 0 && typeof record.confidence_mean === "number") {
    score += record.confidence_mean * FIELD_WEIGHTS.confidence_multiplier;
    reasons.add(`Conf +${(record.confidence_mean * 2).toFixed(2)}`);
  }

  return { score, reasons: Array.from(reasons) };
}

function formatPolygonLine(p: PolygonRecord): string {
  const status = p.ground_truth ? "✅ Verified" : "⏳ Pending";
  const crop = p.crop_type ? p.crop_type : "Not assigned";
  const conf =
    typeof p.confidence_mean === "number"
      ? `${(p.confidence_mean * 100).toFixed(1)}%`
      : "N/A";
  return `• ${p.polygon_id} — Owner: ${p.owner_name || "Unassigned"} | Bhoomi ID: ${
    p.bho_id || "—"
  } | Crop: ${crop} | Confidence: ${conf} | ${status}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      message?: string;
      sessionId?: string;
      locale?: "en" | "hi";
    };

    const message = (body.message || "").trim();
    if (!message) {
      return NextResponse.json(
        { success: false, reply: "Please enter a question." },
        { status: 400 }
      );
    }

    const { data: polygons, totalCount } = await getPolygons();
    const lower = message.toLowerCase();
    const tokens = lower
      .replace(/[^\w\s_]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

    const total = polygons.length;
    const dbTotalLabel =
      totalCount && totalCount > total
        ? `${total} indexed (of ${totalCount.toLocaleString()} total in DB)`
        : `${total}`;
    const verified = polygons.filter((p) => p.ground_truth === true);
    const crops = Array.from(
      new Set(polygons.map((p) => p.crop_type).filter(Boolean))
    ) as string[];
    const confValues = polygons
      .map((p) => p.confidence_mean)
      .filter((v): v is number => typeof v === "number");
    const avgConf =
      confValues.length > 0
        ? (confValues.reduce((a, b) => a + b, 0) / confValues.length) * 100
        : 0;

    const isSummaryQuery =
      /\b(how many|total|count|summary|stats|statistics|overview|kitne|kul)\b/i.test(
        lower
      ) && !/\bfield_\d+/i.test(lower);

    if (isSummaryQuery) {
      const reply = [
        `📊 Database Overview (Weighted RAG over ${dbTotalLabel} polygons):`,
        `• Polygons Indexed: ${dbTotalLabel}`,
        `• Verified (Ground Truth): ${verified.length} (${
          total > 0 ? ((verified.length / total) * 100).toFixed(1) : "0"
        }%)`,
        `• Pending Verification: ${total - verified.length}`,
        `• Mean Confidence Score: ${avgConf.toFixed(1)}%`,
        `• Recorded Crops: ${
          crops.length > 0 ? crops.join(", ") : "None assigned yet"
        }`,
      ].join("\n");

      return NextResponse.json({
        success: true,
        reply,
        matchedIds: verified.slice(0, 5).map((p) => p.polygon_id),
        matches: verified.slice(0, 3).map((p) => ({
          polygon_id: p.polygon_id,
          score: 5,
          reasons: ["Ground Truth Verified"],
        })),
        sessionId: body.sessionId || "default",
        timestamp: new Date().toISOString(),
      });
    }

    if (/\b(highest|best|top|lowest|confidence)\b/i.test(lower)) {
      const sorted = [...polygons]
        .filter((p) => typeof p.confidence_mean === "number")
        .sort((a, b) =>
          /\blowest\b/i.test(lower)
            ? (a.confidence_mean ?? 0) - (b.confidence_mean ?? 0)
            : (b.confidence_mean ?? 0) - (a.confidence_mean ?? 0)
        )
        .slice(0, 5);

      return NextResponse.json({
        success: true,
        reply: [
          `🎯 Top fields by confidence score:`,
          ...sorted.map(formatPolygonLine),
        ].join("\n"),
        matchedIds: sorted.map((p) => p.polygon_id),
        matches: sorted.slice(0, 3).map((p) => ({
          polygon_id: p.polygon_id,
          score: Number(((p.confidence_mean ?? 0) * 10).toFixed(1)),
          reasons: [`Confidence ${((p.confidence_mean ?? 0) * 100).toFixed(1)}%`],
        })),
        sessionId: body.sessionId || "default",
        timestamp: new Date().toISOString(),
      });
    }

    if (
      /\b(verified|ground truth|satyapit)\b/i.test(lower) &&
      tokens.length <= 2
    ) {
      const sample = verified.slice(0, 6);
      return NextResponse.json({
        success: true,
        reply:
          sample.length > 0
            ? [
                `✅ Found ${verified.length} ground-truth verified field(s). Showing top ${sample.length}:`,
                ...sample.map(formatPolygonLine),
              ].join("\n")
            : "No ground-truth verified fields were found.",
        matchedIds: sample.map((p) => p.polygon_id),
        matches: sample.slice(0, 3).map((p) => ({
          polygon_id: p.polygon_id,
          score: FIELD_WEIGHTS.ground_truth,
          reasons: [`Verified (×${FIELD_WEIGHTS.ground_truth})`],
        })),
        sessionId: body.sessionId || "default",
        timestamp: new Date().toISOString(),
      });
    }

    const scored = polygons
      .map((p) => {
        const res = scorePolygon(p, tokens, lower);
        return { record: p, score: res.score, reasons: res.reasons };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);

    if (scored.length === 0) {
      const cropMention = [
        "wheat",
        "rice",
        "cotton",
        "sugarcane",
        "maize",
        "mustard",
      ].find((c) => lower.includes(c));

      const reply = cropMention
        ? `I couldn't find any fields currently tagged with "${cropMention}" in the ${dbTotalLabel} Supabase records. Recorded crops: ${
            crops.length > 0 ? crops.join(", ") : "none assigned yet"
          }.`
        : `I couldn't find an exact match for "${message}". Try asking by Polygon ID (e.g., "field_000000000"), Owner Name (e.g., "Rakesh Kumar"), "verified fields", or "total polygons".`;

      return NextResponse.json({
        success: true,
        reply,
        matchedIds: [],
        matches: [],
        sessionId: body.sessionId || "default",
        timestamp: new Date().toISOString(),
      });
    }

    const topMatches = scored.slice(0, 5);
    const reply = [
      `🔍 Found ${scored.length} matching field(s) (ranked by weighted RAG score):`,
      ...topMatches.map((m) => formatPolygonLine(m.record)),
    ].join("\n");

    return NextResponse.json({
      success: true,
      reply,
      matchedIds: topMatches.map((m) => m.record.polygon_id),
      matches: topMatches.slice(0, 3).map((m) => ({
        polygon_id: m.record.polygon_id,
        score: Number(m.score.toFixed(2)),
        reasons: m.reasons,
      })),
      sessionId: body.sessionId || "default",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Chat API error:", err);
    return NextResponse.json(
      {
        success: false,
        reply: "Unable to query Supabase polygon data right now.",
      },
      { status: 500 }
    );
  }
}
