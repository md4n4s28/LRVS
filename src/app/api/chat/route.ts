import { NextRequest, NextResponse } from "next/server";
import { fetchSupabaseRaw, LIGHT_COLUMNS } from "@/lib/supabaseServer";
import type { PolygonRecord } from "@/types/polygon";

interface GlobalSummaryCache {
  totalCount: number;
  verifiedCount: number;
  avgConfidence: number;
  crops: string[];
  fetchedAt: number;
}

let summaryCache: GlobalSummaryCache | null = null;
let inflightSummary: Promise<GlobalSummaryCache> | null = null;
const SUMMARY_TTL_MS = 60_000;

interface CachedChatPayload {
  reply: string;
  matchedIds: string[];
  matches: Array<{ polygon_id: string; score: number; reasons: string[] }>;
}
const chatResultCache = new Map<string, { value: CachedChatPayload; ts: number }>();
const inflightChat = new Map<string, Promise<CachedChatPayload>>();
const CHAT_CACHE_TTL_MS = 60_000;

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

async function getGlobalSummary(): Promise<GlobalSummaryCache> {
  if (summaryCache && Date.now() - summaryCache.fetchedAt < SUMMARY_TTL_MS) {
    return summaryCache;
  }
  if (inflightSummary) {
    return inflightSummary;
  }

  inflightSummary = (async () => {
    const [sampleRes, verifiedRes] = await Promise.all([
      fetchSupabaseRaw(
        `/Polygons?select=crop_type,confidence_mean,ground_truth&order=polygon_id.asc&limit=200&offset=0`,
        { Prefer: "count=exact" }
      ),
      fetchSupabaseRaw(
        `/Polygons?select=polygon_id&ground_truth=eq.true&limit=1`,
        { Prefer: "count=exact" }
      ),
    ]);

    const totalCount = sampleRes.totalCount ?? sampleRes.data.length;
    const verifiedCount =
      verifiedRes.totalCount ??
      sampleRes.data.filter((r) => r.ground_truth === true).length;

    const crops = Array.from(
      new Set(sampleRes.data.map((r) => r.crop_type).filter(Boolean))
    ) as string[];

    const confs = sampleRes.data
      .map((r) => r.confidence_mean)
      .filter((v): v is number => typeof v === "number");
    const avgConfidence =
      confs.length > 0
        ? (confs.reduce((a, b) => a + b, 0) / confs.length) * 100
        : 0;

    summaryCache = {
      totalCount,
      verifiedCount,
      avgConfidence,
      crops,
      fetchedAt: Date.now(),
    };
    return summaryCache;
  })().finally(() => {
    inflightSummary = null;
  });

  return inflightSummary;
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

async function resolveChatQuery(message: string): Promise<CachedChatPayload> {
  const lower = message.toLowerCase();
  const cached = chatResultCache.get(lower);
  if (cached && Date.now() - cached.ts < CHAT_CACHE_TTL_MS) {
    return cached.value;
  }

  const existing = inflightChat.get(lower);
  if (existing) {
    return existing;
  }

  const task = (async (): Promise<CachedChatPayload> => {
    const summary = await getGlobalSummary();
    const tokens = lower
      .replace(/[^\w\s_]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

    // 1. Database-wide summary intent
    const isSummaryQuery =
      /\b(how many|total|count|summary|stats|statistics|overview|kitne|kul)\b/i.test(
        lower
      ) && !/\bfield_\d+/i.test(lower);

    if (isSummaryQuery) {
      return {
        reply: [
          `📊 Live Database Overview (Full-DB Weighted RAG across ${summary.totalCount.toLocaleString()} polygons):`,
          `• Total Polygons: ${summary.totalCount.toLocaleString()}`,
          `• Verified (Ground Truth): ${summary.verifiedCount.toLocaleString()} (${
            summary.totalCount > 0
              ? ((summary.verifiedCount / summary.totalCount) * 100).toFixed(2)
              : "0"
          }%)`,
          `• Pending Verification: ${(
            summary.totalCount - summary.verifiedCount
          ).toLocaleString()}`,
          `• Mean Confidence (Sample): ${summary.avgConfidence.toFixed(1)}%`,
          `• Recorded Crops: ${
            summary.crops.length > 0 ? summary.crops.join(", ") : "None assigned yet"
          }`,
        ].join("\n"),
        matchedIds: ["field_000000000"],
        matches: [
          {
            polygon_id: "field_000000000",
            score: 5,
            reasons: ["Verified Spotlight"],
          },
        ],
      };
    }

    // 2. Highest / lowest confidence across full DB
    if (/\b(highest|best|top|lowest|confidence)\b/i.test(lower)) {
      const orderDir = /\blowest\b/i.test(lower)
        ? "confidence_mean.asc.nullslast"
        : "confidence_mean.desc.nullslast";
      const { data: sorted } = await fetchSupabaseRaw(
        `/Polygons?select=${LIGHT_COLUMNS}&confidence_mean=not.is.null&order=${orderDir}&limit=5`
      );

      return {
        reply: [
          `🎯 Top fields across all ${summary.totalCount.toLocaleString()} records by confidence:`,
          ...sorted.map(formatPolygonLine),
        ].join("\n"),
        matchedIds: sorted.map((p) => p.polygon_id),
        matches: sorted.slice(0, 3).map((p) => ({
          polygon_id: p.polygon_id,
          score: Number(((p.confidence_mean ?? 0) * 10).toFixed(1)),
          reasons: [
            `Confidence ${((p.confidence_mean ?? 0) * 100).toFixed(1)}%`,
          ],
        })),
      };
    }

    // 3. Verified fields across full DB
    if (
      /\b(verified|ground truth|satyapit)\b/i.test(lower) &&
      tokens.length <= 2
    ) {
      const { data: verified } = await fetchSupabaseRaw(
        `/Polygons?select=${LIGHT_COLUMNS}&ground_truth=eq.true&order=polygon_id.asc&limit=6`
      );

      return {
        reply:
          verified.length > 0
            ? [
                `✅ Found ${summary.verifiedCount.toLocaleString()} ground-truth verified field(s) across ${summary.totalCount.toLocaleString()} total:`,
                ...verified.map(formatPolygonLine),
              ].join("\n")
            : "No ground-truth verified fields were found.",
        matchedIds: verified.map((p) => p.polygon_id),
        matches: verified.slice(0, 3).map((p) => ({
          polygon_id: p.polygon_id,
          score: FIELD_WEIGHTS.ground_truth,
          reasons: [`Verified (×${FIELD_WEIGHTS.ground_truth})`],
        })),
      };
    }

    // 4. Full-DB PostgREST server-side retrieval + weighted re-ranking
    const orClauses = tokens
      .slice(0, 4)
      .flatMap((tok) => {
        const clean = tok.replace(/[(),*]/g, "");
        if (!clean) return [];
        return [
          `polygon_id.ilike.*${clean}*`,
          `owner_name.ilike.*${clean}*`,
          `bho_id.ilike.*${clean}*`,
          `crop_type.ilike.*${clean}*`,
        ];
      });

    let candidates: PolygonRecord[] = [];
    if (orClauses.length > 0) {
      const { data } = await fetchSupabaseRaw(
        `/Polygons?select=${LIGHT_COLUMNS}&or=(${orClauses.join(",")})&limit=60`
      );
      candidates = data;
    }

    const scored = candidates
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

      return {
        reply: cropMention
          ? `I searched all ${summary.totalCount.toLocaleString()} polygons and couldn't find any tagged with "${cropMention}". Recorded crops: ${
              summary.crops.length > 0 ? summary.crops.join(", ") : "none assigned yet"
            }.`
          : `No exact match found across ${summary.totalCount.toLocaleString()} polygons for "${message}". Try Polygon ID (e.g., "field_000000000"), Owner Name (e.g., "Rakesh Kumar"), "verified fields", or "total polygons".`,
        matchedIds: [],
        matches: [],
      };
    }

    const topMatches = scored.slice(0, 5);
    return {
      reply: [
        `🔍 Searched all ${summary.totalCount.toLocaleString()} polygons • Top ${topMatches.length} ranked by Weighted RAG:`,
        ...topMatches.map((m) => formatPolygonLine(m.record)),
      ].join("\n"),
      matchedIds: topMatches.map((m) => m.record.polygon_id),
      matches: topMatches.slice(0, 3).map((m) => ({
        polygon_id: m.record.polygon_id,
        score: Number(m.score.toFixed(2)),
        reasons: m.reasons,
      })),
    };
  })()
    .then((result) => {
      chatResultCache.set(lower, { value: result, ts: Date.now() });
      return result;
    })
    .finally(() => {
      inflightChat.delete(lower);
    });

  inflightChat.set(lower, task);
  return task;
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

    const payload = await resolveChatQuery(message);

    return NextResponse.json({
      success: true,
      ...payload,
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
