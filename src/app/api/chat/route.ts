import { NextRequest, NextResponse } from "next/server";
import { fetchSupabaseRaw, LIGHT_COLUMNS } from "@/lib/supabaseServer";
import type { PolygonRecord } from "@/types/polygon";

type Locale = "en" | "hi";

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
  actionUrl?: string;
  actionLabel?: string;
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
  "how",
  "can",
  "is",
  "are",
  "there",
  "fields",
  "field",
  "polygons",
  "polygon",
  "parcels",
  "parcel",
  "with",
  "for",
  "who",
  "owns",
  "owner",
  "of",
  "in",
  "to",
  "on",
  "tell",
  "about",
  "give",
  "details",
  "please",
  "hai",
  "hain",
  "kya",
  "kaise",
  "ka",
  "ki",
  "ke",
  "kiska",
  "dikhao",
  "batao",
  "कुल",
  "कितने",
  "क्या",
  "कैसे",
  "का",
  "की",
  "के",
  "में",
  "है",
  "हैं",
  "बताएं",
  "दिखाएं",
]);

function scorePolygon(
  record: PolygonRecord,
  tokens: string[],
  rawLower: string,
  locale: Locale
): { score: number; reasons: string[] } {
  const isHi = locale === "hi";
  let score = 0;
  const reasons = new Set<string>();

  const pid = (record.polygon_id || "").toLowerCase();
  const bho = (record.bho_id || "").toLowerCase();
  const owner = (record.owner_name || "").toLowerCase();
  const crop = (record.crop_type || "").toLowerCase();
  const label = (record.field_label || "").toLowerCase();

  if (pid && rawLower.includes(pid)) {
    score += FIELD_WEIGHTS.polygon_id_exact;
    reasons.add(isHi ? "खेत ID मिलान" : "Exact Field ID");
  }
  if (bho && rawLower.includes(bho)) {
    score += FIELD_WEIGHTS.bho_id_exact;
    reasons.add(isHi ? "भूमि ID मिलान" : "Exact Bhoomi ID");
  }
  if (owner && rawLower.includes(owner)) {
    score += FIELD_WEIGHTS.owner_name_exact;
    reasons.add(isHi ? "मालिक का नाम" : "Owner Match");
  }

  for (const token of tokens) {
    if (pid.includes(token)) {
      score += FIELD_WEIGHTS.polygon_id_partial;
      reasons.add(isHi ? "खेत ID" : "Field ID");
    }
    if (bho.includes(token)) {
      score += FIELD_WEIGHTS.bho_id_partial;
      reasons.add(isHi ? "भूमि ID" : "Bhoomi ID");
    }
    if (owner.includes(token)) {
      score += FIELD_WEIGHTS.owner_name_partial;
      reasons.add(isHi ? "मालिक" : "Owner");
    }
    if (crop.includes(token)) {
      score += FIELD_WEIGHTS.crop_type;
      reasons.add(isHi ? "फसल" : "Crop");
    }
    if (label.includes(token)) {
      score += FIELD_WEIGHTS.field_label;
      reasons.add(isHi ? "श्रेणी" : "Label");
    }

    if (
      (token === "verified" ||
        token === "truth" ||
        token === "satyapit" ||
        token === "सत्यापित") &&
      record.ground_truth === true
    ) {
      score += FIELD_WEIGHTS.ground_truth;
      reasons.add(isHi ? "सत्यापित" : "Verified");
    }
    if (
      (token === "unverified" ||
        token === "pending" ||
        token === "lambit" ||
        token === "लंबित") &&
      record.ground_truth !== true
    ) {
      score += FIELD_WEIGHTS.ground_truth;
      reasons.add(isHi ? "लंबित" : "Pending");
    }
  }

  if (score > 0 && typeof record.confidence_mean === "number") {
    score += record.confidence_mean * FIELD_WEIGHTS.confidence_multiplier;
  }

  return { score, reasons: Array.from(reasons) };
}

function formatPolygonLine(p: PolygonRecord, locale: Locale): string {
  const isHi = locale === "hi";
  const status = p.ground_truth
    ? isHi
      ? "सत्यापित"
      : "Verified"
    : isHi
      ? "लंबित"
      : "Pending";
  const crop = p.crop_type || (isHi ? "निर्धारित नहीं" : "Unassigned");
  const conf =
    typeof p.confidence_mean === "number"
      ? `${(p.confidence_mean * 100).toFixed(1)}%`
      : "-";
  if (isHi) {
    return `- ${p.polygon_id} | मालिक: ${p.owner_name || "अज्ञात"} | भूमि ID: ${p.bho_id || "-"} | फसल: ${crop} | विश्वास: ${conf} | ${status}`;
  }
  return `- ${p.polygon_id} | Owner: ${p.owner_name || "Unassigned"} | Bhoomi ID: ${p.bho_id || "-"} | Crop: ${crop} | Confidence: ${conf} | ${status}`;
}

async function resolveChatQuery(
  message: string,
  locale: Locale
): Promise<CachedChatPayload> {
  const isHi = locale === "hi";
  const lower = message.toLowerCase().trim();
  const cacheKey = `${locale}:${lower}`;
  const cached = chatResultCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CHAT_CACHE_TTL_MS) {
    return cached.value;
  }

  const existing = inflightChat.get(cacheKey);
  if (existing) {
    return existing;
  }

  const task = (async (): Promise<CachedChatPayload> => {
    const summary = await getGlobalSummary();

    // 1. Passbook / Khatauni guide intent
    if (
      /(passbook|khatauni|qr|certificate|download|print|पासबुक|खतौनी|डाउनलोड|प्रिंट)/i.test(
        lower
      ) &&
      !/\bfield_\d+/i.test(lower)
    ) {
      return {
        reply: isHi
          ? "डिजिटल खतौनी / पासबुक डाउनलोड करने के लिए:\n1. 'भूमि अभिलेख' (Land Records) या मानचित्र दृश्य खोलें।\n2. अपना खेत चुनें और 'Passbook' बटन दबाएं।\n3. QR सत्यापन लिंक के साथ प्रिंट या PDF सेव करें।"
          : "To download a Digital Khatauni / Passbook:\n1. Open 'Land Records' or click any plot on the GIS Map.\n2. Select 'Passbook' to generate a printable summary with a scannable QR record link.\n3. You can also click 'Download Passbook' on the Home page for a sample record.",
        matchedIds: ["field_000000000"],
        matches: [
          {
            polygon_id: "field_000000000",
            score: 10,
            reasons: [isHi ? "उदाहरण सत्यापित खेत" : "Sample Verified Plot"],
          },
        ],
        actionUrl: "/land-records",
        actionLabel: isHi ? "भूमि अभिलेख खोलें" : "Open Land Records",
      };
    }

    // 2. Boundary Dispute / Overlap check guide intent
    if (
      /(dispute|overlap|conflict|boundary|encroach|विवाद|ओवरलैप|सीमा|टकराव)/i.test(
        lower
      ) &&
      !/\bfield_\d+/i.test(lower)
    ) {
      return {
        reply: isHi
          ? "दो आसन्न खेतों की सीमा जांच (Boundary Overlap Check) करने के लिए:\n1. नीचे दिए 'सीमा विवाद जांच' बटन पर क्लिक करें।\n2. मानचित्र पर किन्हीं दो पास-पास के खेतों पर क्लिक करें (या 'Compare 2 Sample Adjacent Plots' बटन दबाएं)।\n3. सिस्टम तुरंत साझा/ओवरलैप क्षेत्रफल (m² और हेक्टेयर में) दिखा देगा।"
          : "To check a boundary overlap or conflict:\n1. Open 'Boundary Conflict Check' from the Home page or the button below.\n2. Click any two adjacent parcels on the map (or press 'Compare 2 Sample Adjacent Plots').\n3. The tool highlights the shared boundary overlap in square meters and hectares.",
        matchedIds: [],
        matches: [],
        actionUrl: "/map-view?dispute=true",
        actionLabel: isHi ? "सीमा विवाद जांच खोलें" : "Open Boundary Conflict Check",
      };
    }

    // 3. GPS Field Matcher intent
    if (/(gps|my field|find field|locate|coordinate|जीपीएस|अपना खेत|लोकेशन)/i.test(lower)) {
      return {
        reply: isHi
          ? "लाइव GPS द्वारा अपना खेत खोजने के लिए:\n1. नीचे 'GPS खेत पहचान खोलें' पर जाएं या Home पेज पर 'GPS Field Matcher' चुनें।\n2. ब्राउज़र में लोकेशन अनुमति दें (या मैन्युअल अक्षांश/देशांतर डालें)।\n3. मानचित्र तुरंत आपके सबसे नज़दीकी पंजीकृत खेत पर ज़ूम हो जाएगा।"
          : "To locate your plot using live GPS:\n1. Open 'GPS Field Matcher' below.\n2. Allow browser location access (or enter your coordinates manually).\n3. The map highlights and zooms directly to your matching field parcel.",
        matchedIds: [],
        matches: [],
        actionUrl: "/map-view?gps=true",
        actionLabel: isHi ? "GPS खेत पहचान खोलें" : "Open GPS Field Matcher",
      };
    }

    // 4. Seasonal Crop Advisory intent (Haryana / Panipat / Rabi / Kharif / Zaid)
    if (
      /(which crop|best crop|recommend|rabi|kharif|zaid|sow|panipat|karnal|haryana|कौन सी फसल|रबी|खरीफ|जायद|फसल सुझाव|पानीपत|हरियाणा)/i.test(
        lower
      ) &&
      !/\bfield_\d+/i.test(lower)
    ) {
      return {
        reply: isHi
          ? "हरियाणा (पानीपत क्षेत्र) के लिए मुख्य मौसमी फसलें:\n• रबी (नव-अप्रैल): गेहूं (HD-2967 / DBW-187), सरसों (RH-749), गन्ना (Co-0238), बरसीम।\n• खरीफ (जून-अक्तू): बासमती धान (PB-1121 / CSR-30), मक्का, कपास।\n• जायद (अप्रैल-जून): मूंग, चारा मक्का।\n\nअपने खेत के आकार के अनुसार सटीक 3D उपज अनुमान देखने के लिए Home पेज पर 'स्थान और मौसम के अनुसार फसल सुझाव' अनुभाग देखें।"
          : "Recommended seasonal crops for Panipat / Haryana:\n- Rabi (Nov - Apr): Wheat (HD-2967 / DBW-187), Mustard (RH-749 Sarson), Sugarcane (Co-0238), Berseem.\n- Kharif (Jun - Oct): Basmati Paddy (PB-1121), Maize, Cotton.\n- Zaid (Apr - Jun): Summer Moong, Fodder Maize.\n\nUse the Crop Recommendations section on the Home page to compare live weather suitability and expected harvest in quintals for your field size.",
        matchedIds: [],
        matches: [],
        actionUrl: "/#crop-advisory",
        actionLabel: isHi ? "फसल सुझाव देखें" : "View Crop Advisory",
      };
    }

    // 5. Database-wide summary intent (EN & HI)
    const isSummaryQuery =
      /(how many|total|count|summary|stats|statistics|overview|kitne|kul|कुल|कितने|सारांश|आंकड़े)/i.test(
        lower
      ) && !/\bfield_\d+/i.test(lower);

    if (isSummaryQuery) {
      const verifiedPct =
        summary.totalCount > 0
          ? ((summary.verifiedCount / summary.totalCount) * 100).toFixed(2)
          : "0";
      const pendingCount = summary.totalCount - summary.verifiedCount;

      return {
        reply: isHi
          ? [
              `भूमि अभिलेख डेटाबेस सारांश (कुल ${summary.totalCount.toLocaleString()} खेत):`,
              `- कुल पंजीकृत खेत: ${summary.totalCount.toLocaleString()}`,
              `- सत्यापित खेत: ${summary.verifiedCount.toLocaleString()} (${verifiedPct}%)`,
              `- सत्यापन लंबित: ${pendingCount.toLocaleString()}`,
              `- औसत सीमा विश्वास स्तर (नमूना): ${summary.avgConfidence.toFixed(1)}%`,
            ].join("\n")
          : [
              `Bhoomi Abhilekh Records Overview (${summary.totalCount.toLocaleString()} total parcels):`,
              `- Total Registered Parcels: ${summary.totalCount.toLocaleString()}`,
              `- Verified Fields: ${summary.verifiedCount.toLocaleString()} (${verifiedPct}%)`,
              `- Pending Verification: ${pendingCount.toLocaleString()}`,
              `- Average Boundary Confidence: ${summary.avgConfidence.toFixed(1)}%`,
            ].join("\n"),
        matchedIds: ["field_000000000"],
        matches: [
          {
            polygon_id: "field_000000000",
            score: 10,
            reasons: [isHi ? "सत्यापित खेत उदाहरण" : "Verified Sample Plot"],
          },
        ],
        actionUrl: "/land-records",
        actionLabel: isHi ? "सभी अभिलेख देखें" : "Browse All Records",
      };
    }

    // 6. Highest / lowest confidence across full DB (EN & HI)
    if (/(highest|best|top|lowest|confidence|उच्चतम|सर्वोत्तम|शीर्ष|विश्वास)/i.test(lower)) {
      const orderDir = /\blowest\b/i.test(lower)
        ? "confidence_mean.asc.nullslast"
        : "confidence_mean.desc.nullslast";
      const { data: sorted } = await fetchSupabaseRaw(
        `/Polygons?select=${LIGHT_COLUMNS}&confidence_mean=not.is.null&order=${orderDir}&limit=5`
      );

      return {
        reply: isHi
          ? [
              `उच्चतम सीमा विश्वास स्तर वाले शीर्ष ${sorted.length} खेत:`,
              ...sorted.map((p) => formatPolygonLine(p, locale)),
            ].join("\n")
          : [
              `Top ${sorted.length} parcels by boundary confidence:`,
              ...sorted.map((p) => formatPolygonLine(p, locale)),
            ].join("\n"),
        matchedIds: sorted.map((p) => p.polygon_id),
        matches: sorted.slice(0, 3).map((p) => ({
          polygon_id: p.polygon_id,
          score: Number(((p.confidence_mean ?? 0) * 100).toFixed(1)),
          reasons: [
            `${((p.confidence_mean ?? 0) * 100).toFixed(1)}% ${isHi ? "विश्वास" : "Confidence"}`,
          ],
        })),
      };
    }

    // 7. Verified fields lookup (EN & HI)
    const tokens = lower
      .replace(/[^\p{L}\p{N}\s_]/gu, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

    if (
      /(verified|ground truth|satyapit|सत्यापित|प्रमाणित)/i.test(lower) &&
      tokens.length <= 2
    ) {
      const { data: verified } = await fetchSupabaseRaw(
        `/Polygons?select=${LIGHT_COLUMNS}&ground_truth=eq.true&order=polygon_id.asc&limit=5`
      );

      return {
        reply:
          verified.length > 0
            ? isHi
              ? [
                  `कुल ${summary.totalCount.toLocaleString()} में से ${summary.verifiedCount.toLocaleString()} सत्यापित खेत मिले:`,
                  ...verified.map((p) => formatPolygonLine(p, locale)),
                ].join("\n")
              : [
                  `Found ${summary.verifiedCount.toLocaleString()} verified field(s) out of ${summary.totalCount.toLocaleString()} parcels:`,
                  ...verified.map((p) => formatPolygonLine(p, locale)),
                ].join("\n")
            : isHi
              ? "कोई सत्यापित खेत नहीं मिला।"
              : "No verified fields were found.",
        matchedIds: verified.map((p) => p.polygon_id),
        matches: verified.slice(0, 3).map((p) => ({
          polygon_id: p.polygon_id,
          score: 100,
          reasons: [isHi ? "सत्यापित" : "Verified"],
        })),
      };
    }

    // 8. Full-DB PostgREST server-side retrieval + weighted ranking (only ASCII/alphanumeric words hit ilike safely)
    const asciiTokens = tokens.filter((t) => /^[a-z0-9_]+$/i.test(t));
    const orClauses = asciiTokens.slice(0, 4).flatMap((tok) => {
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
        const res = scorePolygon(p, tokens, lower, locale);
        return { record: p, score: res.score, reasons: res.reasons };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);

    if (scored.length === 0) {
      return {
        reply: isHi
          ? `"${message}" के लिए कोई सीधा अभिलेख नहीं मिला। आप ये पूछ सकते हैं:\n• किसी मालिक या खेत ID से खोज (जैसे "Rakesh Kumar" या "field_000000000")\n• "कुल खेत" या "सत्यापित खेत"\n• "पासबुक कैसे डाउनलोड करें?"\n• "रबी की प्रमुख फसलें"`
          : `No matching land record found for "${message}". Try asking:\n- Owner or ID lookup (e.g. "Rakesh Kumar" or "field_000000000")\n- "Total parcels" or "Verified fields"\n- "How to download passbook?"\n- "How to check boundary overlap?"`,
        matchedIds: [],
        matches: [],
      };
    }

    const topMatches = scored.slice(0, 5);
    return {
      reply: isHi
        ? [
            `${summary.totalCount.toLocaleString()} अभिलेखों में से ${topMatches.length} प्रमुख परिणाम मिले:`,
            ...topMatches.map((m) => formatPolygonLine(m.record, locale)),
          ].join("\n")
        : [
            `Found ${topMatches.length} matching record(s) across ${summary.totalCount.toLocaleString()} parcels:`,
            ...topMatches.map((m) => formatPolygonLine(m.record, locale)),
          ].join("\n"),
      matchedIds: topMatches.map((m) => m.record.polygon_id),
      matches: topMatches.slice(0, 3).map((m) => ({
        polygon_id: m.record.polygon_id,
        score: Number(m.score.toFixed(1)),
        reasons: m.reasons,
      })),
    };
  })()
    .then((result) => {
      chatResultCache.set(cacheKey, { value: result, ts: Date.now() });
      return result;
    })
    .finally(() => {
      inflightChat.delete(cacheKey);
    });

  inflightChat.set(cacheKey, task);
  return task;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      message?: string;
      sessionId?: string;
      locale?: Locale;
    };

    const locale: Locale = body.locale === "hi" ? "hi" : "en";
    const message = (body.message || "").trim();
    if (!message) {
      return NextResponse.json(
        {
          success: false,
          reply: locale === "hi" ? "कृपया अपना प्रश्न लिखें।" : "Please enter a question.",
        },
        { status: 400 }
      );
    }

    const payload = await resolveChatQuery(message, locale);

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
        reply: "Unable to query land records right now.",
      },
      { status: 500 }
    );
  }
}
