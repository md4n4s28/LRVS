"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart3,
  CalendarCheck2,
  CheckCircle2,
  CloudRain,
  Droplets,
  IndianRupee,
  LocateFixed,
  MapPin,
  Sprout,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

type SeasonKey = "rabi" | "kharif" | "zaid";
type CalendarStatus = "sow_now" | "growing_now" | "off_season";
type ChartMetric = "return" | "yield" | "fit";

interface CropRecommendation {
  id: string;
  nameEn: string;
  nameHi: string;
  categoryEn: string;
  categoryHi: string;
  confidencePct: number;
  isMajorAreaCrop: boolean;
  yieldTonsPerHa: number;
  estimatedFieldTons: number;
  estimatedFieldQuintals: number;
  sowingWindowEn: string;
  sowingWindowHi: string;
  calendarStatus: CalendarStatus;
  calendarBadgeEn: string;
  calendarBadgeHi: string;
  mandiPriceInrPerQ: number;
  isLiveMandi: boolean;
  mandiCount: number | null;
  priceTrendPct: number | null;
  priceBasisEn: string;
  priceBasisHi: string;
  demandLevelEn: string;
  demandLevelHi: string;
  estimatedValueInr: number;
  reasonEn: string;
  reasonHi: string;
}

interface MarketPulseItem {
  name: string;
  inrPerQuintal: number;
  pctChange: number;
  markets: number;
  asOf: string;
}

interface CropAdvisoryResponse {
  location: {
    districtId: string;
    labelEn: string;
    labelHi: string;
    lat: number;
    lng: number;
    soilTypeEn: string;
    soilTypeHi: string;
    avgFieldHa: number;
  };
  season: SeasonKey;
  detectedSeason: SeasonKey;
  currentMonth: {
    number: number;
    nameEn: string;
    nameHi: string;
  };
  majorCurrentCrops: string[];
  weather: {
    tempC: number;
    humidityPct: number;
    precipitationMm: number;
    windKmh: number;
    soilMoisture: number;
    soilTempC: number;
    rain7dMm: number;
    et0MmDay: number;
    source: string;
  };
  liveMarketPulse: MarketPulseItem[];
  recommendations: CropRecommendation[];
  availableDistricts: { id: string; nameEn: string; nameHi: string }[];
  openSourceApis: string[];
}

const SEASON_LABELS: Record<SeasonKey, { en: string; hi: string; months: string }> = {
  rabi: { en: "Rabi (Winter)", hi: "रबी (सर्दियां)", months: "Nov - Apr" },
  kharif: { en: "Kharif (Monsoon)", hi: "खरीफ (मानसून)", months: "Jun - Oct" },
  zaid: { en: "Zaid (Summer)", hi: "जायद (गर्मी)", months: "Apr - Jun" },
};

export default function CropAdvisorySection() {
  const { locale } = useLanguage();
  const isHi = locale === "hi";

  const [district, setDistrict] = useState<string>("panipat");
  const [season, setSeason] = useState<SeasonKey | "auto">("auto");
  const [fieldAreaHa, setFieldAreaHa] = useState<number>(0.5);
  const [selectedCropId, setSelectedCropId] = useState<string | null>(null);
  const [chartMetric, setChartMetric] = useState<ChartMetric>("fit");
  const [customCoords, setCustomCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [data, setData] = useState<CropAdvisoryResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState<number>(0);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    const sp = new URLSearchParams();
    if (customCoords) {
      sp.set("lat", String(customCoords.lat));
      sp.set("lng", String(customCoords.lng));
    } else {
      sp.set("district", district);
    }
    if (season !== "auto") {
      sp.set("season", season);
    }
    sp.set("fieldAreaHa", String(fieldAreaHa));

    fetch(`/api/crop-recommend?${sp.toString()}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<CropAdvisoryResponse>;
      })
      .then((json) => {
        setFetchError(null);
        setData(json);
      })
      .catch((err) => {
        if ((err as Error)?.name === "AbortError") return;
        console.error("Failed to fetch crop advisory:", err);
        setFetchError(
          err instanceof Error ? err.message : "Failed to load crop & market data"
        );
      })
      .finally(() => {
        clearTimeout(timer);
        setLoading(false);
      });

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [district, season, fieldAreaHa, customCoords, retryTick]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setGpsNotice(
        isHi
          ? "ब्राउज़र GPS उपलब्ध नहीं है - पानीपत दिखाया जा रहा है।"
          : "Geolocation is unavailable in this browser - showing Panipat, Haryana."
      );
      return;
    }
    setGpsNotice(isHi ? "आपका स्थान देखा जा रहा है..." : "Detecting your location...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCustomCoords({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        });
        setGpsNotice(null);
      },
      () => {
        setGpsNotice(
          isHi
            ? "स्थान अनुमति नहीं मिली - ऊपर दिए जिले चुनें।"
            : "Location access declined - select a Haryana district above."
        );
      }
    );
  };

  const activeSeason: SeasonKey =
    season === "auto" ? data?.detectedSeason || "rabi" : season;

  const activeCrop =
    data?.recommendations.find((r) => r.id === selectedCropId) ??
    data?.recommendations[0] ??
    null;

  const districtBenchmarkHa = data?.location?.avgFieldHa ?? 0.48;
  const activeCropYieldPerHa = activeCrop?.yieldTonsPerHa ?? 4.9;
  const userFieldQ = Number((activeCropYieldPerHa * fieldAreaHa * 10).toFixed(1));
  const districtAvgQ = Number((activeCropYieldPerHa * districtBenchmarkHa * 10).toFixed(1));
  const benchmarkOneHaQ = Number((activeCropYieldPerHa * 1.0 * 10).toFixed(1));

  const recs = data?.recommendations ?? [];
  const maxChartVal = Math.max(
    1,
    ...recs.map((c) =>
      chartMetric === "return"
        ? c.estimatedValueInr
        : chartMetric === "yield"
          ? c.estimatedFieldQuintals
          : c.confidencePct
    )
  );

  const recGridClass =
    recs.length <= 2
      ? "grid-cols-1 sm:grid-cols-2"
      : recs.length === 3
        ? "grid-cols-1 md:grid-cols-3"
        : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";

  const seasonMatchesNow = !data || activeSeason === data.detectedSeason;

  return (
    <section
      id="crop-advisory"
      className="scroll-mt-24 mx-auto max-w-[1440px] px-5 pt-10 sm:px-8 lg:px-12"
    >
      <div className="overflow-hidden rounded-2xl border border-[#E5DDD3] bg-white shadow-xs">
        {/* Header & Simple Controls */}
        <div className="border-b border-[#EFE8DF] bg-[#FAF6F0] px-6 py-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#8B4513]">
                <Sprout className="h-3.5 w-3.5" />
                {isHi
                  ? "फसल कैलेंडर • लाइव मौसम • मंडी बाजार मांग"
                  : "CROP CALENDAR • LIVE WEATHER • MANDI MARKET DEMAND"}
              </div>
              <h2 className="mt-1 text-xl font-bold text-[#1A1A1A] sm:text-2xl">
                {isHi
                  ? "आपके खेत के लिए अभी कौन सी फसल बेहतर है?"
                  : "Which Crop Is Best for Your Field Right Now?"}
              </h2>
              <p className="mt-0.5 text-xs text-stone-600 sm:text-sm">
                {isHi
                  ? "मौसम, आज का फसल कैलेंडर, अनुमानित उपज और लाइव मंडी कीमत एक जगह देखें।"
                  : "See what grows best this month, compare expected harvest across crops, and check real-time mandi market rates."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2 rounded-xl border border-[#DFD5C7] bg-white px-3.5 py-2 shadow-2xs">
                <MapPin className="h-4 w-4 text-[#8B4513]" />
                <select
                  aria-label={isHi ? "जिला चुनें" : "Select District"}
                  value={customCoords ? "custom" : district}
                  onChange={(e) => {
                    setCustomCoords(null);
                    setGpsNotice(null);
                    setSelectedCropId(null);
                    setDistrict(e.target.value);
                  }}
                  className="bg-transparent text-xs font-semibold text-[#1A1A1A] focus:outline-none sm:text-sm"
                >
                  {(
                    data?.availableDistricts || [
                      { id: "panipat", nameEn: "Panipat, Haryana", nameHi: "पानीपत, हरियाणा" },
                      { id: "jind", nameEn: "Jind, Haryana", nameHi: "जींद, हरियाणा" },
                      { id: "karnal", nameEn: "Karnal, Haryana", nameHi: "करनाल, हरियाणा" },
                      { id: "hisar", nameEn: "Hisar, Haryana", nameHi: "हिसार, हरियाणा" },
                    ]
                  ).map((d) => (
                    <option key={d.id} value={d.id}>
                      {isHi ? d.nameHi : d.nameEn}
                    </option>
                  ))}
                  {customCoords && (
                    <option value="custom">
                      {isHi ? "मेरा स्थान (GPS)" : "My Location (GPS)"}
                    </option>
                  )}
                </select>
              </div>

              <button
                type="button"
                onClick={handleUseMyLocation}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#D8CBB8] bg-white px-3.5 py-2 text-xs font-semibold text-[#723814] transition-colors hover:bg-[#F5EDE3]"
              >
                <LocateFixed className="h-3.5 w-3.5 text-[#8B4513]" />
                {isHi ? "मेरा स्थान उपयोग करें" : "Use My Location"}
              </button>
            </div>
          </div>

          {gpsNotice && (
            <p className="mt-2.5 text-xs font-medium text-[#8B4513]">{gpsNotice}</p>
          )}

          {/* Step 1 Season + Step 2 Field Size */}
          <div className="mt-4 flex flex-col gap-3 border-t border-[#EAE0D5] pt-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-stone-600">
                {isHi ? "1. फसल मौसम:" : "1. Crop Season:"}
              </span>
              {(["rabi", "kharif", "zaid"] as const).map((s) => {
                const selected = activeSeason === s;
                const isTodaySeason = data?.detectedSeason === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setSelectedCropId(null);
                      setSeason(s);
                    }}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      selected
                        ? "bg-[#8B4513] text-white shadow-xs"
                        : "border border-[#DFD5C7] bg-white text-stone-700 hover:bg-[#FAF7F2]"
                    }`}
                  >
                    <span>
                      {isHi ? SEASON_LABELS[s].hi : SEASON_LABELS[s].en}
                    </span>
                    {isTodaySeason && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          selected
                            ? "bg-white/20 text-white"
                            : "border border-[#DFD5C7] bg-[#F5EDE3] text-[#8B4513]"
                        }`}
                      >
                        {isHi ? "अभी चालू" : "Current"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-stone-600">
                {isHi ? "2. आपके खेत का क्षेत्रफल:" : "2. Your Field Size:"}
              </span>
              {[0.25, 0.5, 1, 2].map((ha) => (
                <button
                  key={ha}
                  type="button"
                  onClick={() => setFieldAreaHa(ha)}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    fieldAreaHa === ha
                      ? "bg-[#0E3150] text-white"
                      : "border border-[#DFD5C7] bg-white text-stone-700 hover:bg-[#FAF7F2]"
                  }`}
                >
                  {ha} ha ({(ha * 2.471).toFixed(2)} {isHi ? "एकड़" : "ac"})
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6">
          {loading && !data ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="h-64 animate-pulse rounded-xl bg-[#FAF6F0] lg:col-span-5" />
              <div className="h-64 animate-pulse rounded-xl bg-[#FAF6F0] lg:col-span-7" />
            </div>
          ) : fetchError && !data ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DFD5C7] bg-[#FAF6F0] px-4 py-3 text-xs text-[#723814]">
              <span>
                {isHi
                  ? "लाइव मौसम और बाजार डेटा लोड नहीं हो सका। कृपया पुनः प्रयास करें।"
                  : `Could not load weather & mandi market data (${fetchError}).`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setRetryTick((n) => n + 1);
                }}
                className="cursor-pointer rounded-lg bg-[#8B4513] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#723814]"
              >
                {isHi ? "पुनः प्रयास करें" : "Retry"}
              </button>
            </div>
          ) : data ? (
            <div className="space-y-6">
              {!seasonMatchesNow && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                  <CalendarCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-[#8B4513]" />
                  <p>
                    {isHi
                      ? `ध्यान दें: अभी ${data.currentMonth.nameHi} का महीना है (${SEASON_LABELS[data.detectedSeason].hi})। नीचे दिखाई गई ${SEASON_LABELS[activeSeason].hi} फसलें वर्तमान फसल कैलेंडर से बाहर हैं - इन्हें सही मौसम (${SEASON_LABELS[activeSeason].months}) में ही बोएं।`
                      : `Crop Calendar Notice: Today is ${data.currentMonth.nameEn} (${SEASON_LABELS[data.detectedSeason].en}). The ${SEASON_LABELS[activeSeason].en} crops shown below are for planning ahead - wait until ${SEASON_LABELS[activeSeason].months} before sowing.`}
                  </p>
                </div>
              )}

              {/* 2-Column Overview: Weather/Calendar/Market (Left) + Interactive Crop Comparison Graph (Right) */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
                {/* Left Column */}
                <div className="flex flex-col justify-between gap-4 lg:col-span-5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                    <div className="rounded-xl border border-[#E5DDD3] bg-[#FCFBF9] p-3.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-stone-500">
                        <CloudRain className="h-3.5 w-3.5 text-[#0E3150]" />
                        {isHi ? "आज का मौसम व 7-दिन वर्षा" : "Weather & 7-Day Rain"}
                      </div>
                      <p className="mt-1 text-base font-bold text-[#1A1A1A]">
                        {data.weather.tempC}°C{" "}
                        <span className="text-xs font-medium text-stone-500">
                          • {data.weather.rain7dMm} mm {isHi ? "अनुमान" : "rain"}
                        </span>
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#E5DDD3] bg-[#FCFBF9] p-3.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-stone-500">
                        <Droplets className="h-3.5 w-3.5 text-[#8B4513]" />
                        {isHi ? "मिट्टी की नमी व किस्म" : "Soil Moisture & Type"}
                      </div>
                      <p className="mt-1 text-base font-bold text-[#1A1A1A]">
                        {Math.round(data.weather.soilMoisture * 100)}%{" "}
                        <span className="text-xs font-medium text-stone-500">
                          • {isHi ? data.location.soilTypeHi.split(" ")[0] : data.location.soilTypeEn.split(" (")[0]}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Crop Calendar Status Card (Website Theme Navy/Brown) */}
                  <div className="rounded-xl border border-[#DFD5C7] bg-[#FAF6F0] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#723814]">
                        <CalendarCheck2 className="h-4 w-4 text-[#8B4513]" />
                        {isHi
                          ? `फसल कैलेंडर (${data.currentMonth.nameHi})`
                          : `Crop Calendar (${data.currentMonth.nameEn})`}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          seasonMatchesNow
                            ? "border border-[#C9D8E6] bg-[#EEF4F9] text-[#0E3150]"
                            : "border border-amber-200 bg-amber-100 text-amber-900"
                        }`}
                      >
                        {seasonMatchesNow
                          ? isHi
                            ? "सही मौसम सक्रिय"
                            : "In Season Now"
                          : isHi
                            ? "अग्रिम योजना"
                            : "Off-Season Planning"}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-stone-600">
                      {isHi ? "क्षेत्र की प्रमुख फसलें:" : "Major local crops grown here:"}{" "}
                      <strong className="text-[#1A1A1A]">
                        {data.majorCurrentCrops.join(" • ")}
                      </strong>
                    </p>
                  </div>

                  {/* Live Agmarknet Mandi Market Demand Card */}
                  <div className="rounded-xl border border-[#E5DDD3] bg-[#FCFBF9] p-4">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0E3150]">
                        <IndianRupee className="h-3.5 w-3.5 text-[#8B4513]" />
                        {isHi
                          ? "लाइव मंडी बाजार भाव (Agmarknet)"
                          : "Live Mandi Market Demand (Agmarknet)"}
                      </span>
                      <span className="rounded border border-[#DFD5C7] bg-[#F5EDE3] px-2 py-0.5 text-[10px] font-semibold text-[#8B4513]">
                        {data.liveMarketPulse.length > 0
                          ? isHi
                            ? "लाइव डेटा"
                            : "Live Feed"
                          : isHi
                            ? "MSP संदर्भ"
                            : "MSP Ref"}
                      </span>
                    </div>

                    {data.liveMarketPulse.length > 0 ? (
                      <div className="grid grid-cols-2 gap-2">
                        {data.liveMarketPulse.slice(0, 4).map((m) => (
                          <div
                            key={m.name}
                            className="flex items-center justify-between rounded-lg border border-[#EAE0D5] bg-white px-2.5 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[#1A1A1A]">
                                {m.name.replace("Raw Cotton (Kapas)", "Cotton")}
                              </p>
                              <p className="text-[10px] text-stone-500">
                                {m.markets} {isHi ? "मंडियां" : "mandis"}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="font-bold text-[#8B4513]">
                                ₹{m.inrPerQuintal.toLocaleString()}
                              </p>
                              <p
                                className={`inline-flex items-center gap-0.5 text-[10px] font-semibold ${
                                  m.pctChange < 0 ? "text-amber-700" : "text-[#0E3150]"
                                }`}
                              >
                                {m.pctChange < 0 ? (
                                  <TrendingDown className="h-2.5 w-2.5" />
                                ) : (
                                  <TrendingUp className="h-2.5 w-2.5" />
                                )}
                                {m.pctChange > 0 ? `+${m.pctChange}%` : `${m.pctChange}%`}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-stone-500">
                        {isHi
                          ? "सरकारी MSP और क्षेत्रीय मंडी दरों के आधार पर अनुमान दिखाया जा रहा है।"
                          : "Using official Haryana MSP and regional mandi rate benchmarks."}
                      </p>
                    )}
                  </div>
                </div>

                {/* Right Column: Interactive Comparison Bar Graph Replacing Cubes */}
                <div className="flex flex-col justify-between rounded-xl border border-[#E5DDD3] bg-[#FCFBF9] p-5 lg:col-span-7">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#1A1A1A] sm:text-base">
                        <BarChart3 className="h-4 w-4 text-[#8B4513]" />
                        {isHi
                          ? "फसल तुलना ग्राफ (आपके खेत के अनुसार)"
                          : "Crop Comparison Graph for Your Field"}
                      </h3>
                      <p className="mt-0.5 text-xs text-stone-500">
                        {isHi
                          ? "किसी भी बार पर क्लिक करके उस फसल का विवरण देखें"
                          : "Click any bar to inspect harvest, rate & suitability for"}{" "}
                        <strong className="text-[#8B4513]">{fieldAreaHa} ha</strong>
                      </p>
                    </div>

                    {/* Metric Switcher */}
                    <div className="inline-flex rounded-lg border border-[#DFD5C7] bg-white p-0.5">
                      {(
                        [
                          { id: "fit", en: "Suitability %", hi: "उपयुक्तता %" },
                          { id: "return", en: "Est. Value ₹", hi: "अनुमानित ₹" },
                          { id: "yield", en: "Harvest (Q)", hi: "उपज (Q)" },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setChartMetric(tab.id)}
                          className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            chartMetric === tab.id
                              ? "bg-[#0E3150] text-white"
                              : "text-stone-600 hover:bg-[#FAF6F0]"
                          }`}
                        >
                          {isHi ? tab.hi : tab.en}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Interactive Horizontal Comparison Bars */}
                  <div className="mt-4 space-y-3 rounded-xl border border-[#EFE8DF] bg-white p-4">
                    {recs.map((crop) => {
                      const isSelected = activeCrop?.id === crop.id;
                      const val =
                        chartMetric === "return"
                          ? crop.estimatedValueInr
                          : chartMetric === "yield"
                            ? crop.estimatedFieldQuintals
                            : crop.confidencePct;
                      const pctWidth = Math.max(8, Math.round((val / maxChartVal) * 100));
                      const valText =
                        chartMetric === "return"
                          ? `₹${crop.estimatedValueInr.toLocaleString()}`
                          : chartMetric === "yield"
                            ? `${crop.estimatedFieldQuintals} Q`
                            : `${crop.confidencePct}%`;

                      return (
                        <button
                          key={crop.id}
                          type="button"
                          onClick={() => setSelectedCropId(crop.id)}
                          className={`block w-full cursor-pointer rounded-lg p-2 text-left transition-colors ${
                            isSelected ? "bg-[#FAF6F0]" : "hover:bg-[#FCFBF9]"
                          }`}
                        >
                          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className={`truncate font-bold ${
                                  isSelected ? "text-[#8B4513]" : "text-[#1A1A1A]"
                                }`}
                              >
                                {isHi ? crop.nameHi : crop.nameEn}
                              </span>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  crop.calendarStatus === "off_season"
                                    ? "bg-amber-50 text-amber-800"
                                    : "bg-[#EEF4F9] text-[#0E3150]"
                                }`}
                              >
                                {crop.calendarStatus === "off_season"
                                  ? isHi
                                    ? "ऑफ-सीज़न"
                                    : "Off-Season"
                                  : isHi
                                    ? "मौसम अनुकूल"
                                    : "In Season"}
                              </span>
                            </div>
                            <span className="shrink-0 font-bold tabular-nums text-[#0E3150]">
                              {valText}
                            </span>
                          </div>
                          <div className="h-3.5 w-full overflow-hidden rounded-full bg-[#EDE3D6]">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                isSelected
                                  ? "bg-[#8B4513]"
                                  : crop.calendarStatus === "off_season"
                                    ? "bg-[#C7A687]"
                                    : "bg-[#0E3150]"
                              }`}
                              style={{ width: `${pctWidth}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Clear Selected Crop Benchmark Summary */}
                  {activeCrop && (
                    <div className="mt-4 grid grid-cols-3 gap-2.5 rounded-xl border border-[#E5DDD3] bg-[#FAF6F0] p-3 text-center">
                      <div>
                        <p className="text-[10px] font-medium text-stone-500">
                          {isHi ? `आपका खेत (${fieldAreaHa} ha)` : `Your Field (${fieldAreaHa} ha)`}
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold text-[#8B4513]">
                          {userFieldQ} Q
                        </p>
                        <p className="text-[10px] font-semibold text-[#0E3150]">
                          ₹{activeCrop.estimatedValueInr.toLocaleString()}
                        </p>
                      </div>
                      <div className="border-x border-[#DFD5C7]">
                        <p className="text-[10px] font-medium text-stone-500">
                          {isHi
                            ? `स्थानीय औसत (${districtBenchmarkHa} ha)`
                            : `Local Avg (${districtBenchmarkHa} ha)`}
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold text-[#1A1A1A]">
                          {districtAvgQ} Q
                        </p>
                        <p className="text-[10px] text-stone-500">
                          {isHi ? "जिले का औसत प्लॉट" : "Typical plot yield"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-medium text-stone-500">
                          {isHi ? "1 हेक्टेयर मानक" : "1 Hectare Scale"}
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold text-[#0E3150]">
                          {benchmarkOneHaQ} Q
                        </p>
                        <p className="text-[10px] text-stone-500">
                          ₹{activeCrop.mandiPriceInrPerQ.toLocaleString()}/Q
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Crop Cards with Theme Colors (No Green Badges) */}
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#1A1A1A] sm:text-base">
                    {isHi
                      ? `${fieldAreaHa} हेक्टेयर खेत के लिए सुझाई गई फसलें`
                      : `Recommended Crops for ${fieldAreaHa} ha / ${(fieldAreaHa * 2.471).toFixed(2)} acres`}
                  </h3>
                  <span className="text-[11px] text-stone-500">
                    {isHi ? "1 क्विंटल = 100 किग्रा" : "1 Quintal = 100 kg"}
                  </span>
                </div>

                <div className={`grid gap-4 ${recGridClass}`}>
                  {recs.map((crop, idx) => {
                    const isSelected = activeCrop?.id === crop.id;
                    const isBest = idx === 0;
                    const inCalendar = crop.calendarStatus !== "off_season";

                    return (
                      <button
                        key={crop.id}
                        type="button"
                        onClick={() => setSelectedCropId(crop.id)}
                        className={`flex cursor-pointer flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                          isSelected
                            ? "border-[#8B4513] bg-[#FFFDF9] ring-1 ring-[#8B4513] shadow-sm"
                            : "border-[#E5DDD3] bg-[#FCFBF9] hover:border-[#C9B9A6] hover:bg-white"
                        }`}
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                              {isHi ? crop.categoryHi : crop.categoryEn}
                            </span>
                            {isBest && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#8B4513] px-2.5 py-0.5 text-[10px] font-bold text-white">
                                <CheckCircle2 className="h-3 w-3" />
                                {inCalendar
                                  ? isHi
                                    ? "अभी सर्वश्रेष्ठ"
                                    : "Best Pick Now"
                                  : isHi
                                    ? "शीर्ष विकल्प"
                                    : "Top Choice"}
                              </span>
                            )}
                          </div>

                          <p className="mt-1.5 text-sm font-bold text-[#1A1A1A]">
                            {isHi ? crop.nameHi : crop.nameEn}
                          </p>

                          <div className="mt-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                inCalendar
                                  ? "border border-[#C9D8E6] bg-[#EEF4F9] text-[#0E3150]"
                                  : "border border-amber-200 bg-amber-50 text-amber-800"
                              }`}
                            >
                              <CalendarCheck2 className="h-3 w-3" />
                              {isHi ? crop.calendarBadgeHi : crop.calendarBadgeEn}
                            </span>
                          </div>

                          <p className="mt-2.5 text-xs leading-relaxed text-stone-600">
                            {isHi ? crop.reasonHi : crop.reasonEn}
                          </p>

                          <div className="mt-3">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-stone-600">
                                {isHi ? "खेत और बाजार अनुकूलता" : "Field & Market Fit"}
                              </span>
                              <span className="font-bold text-[#8B4513]">
                                {crop.confidencePct}%
                              </span>
                            </div>
                            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#EDE3D6]">
                              <div
                                className="h-full rounded-full bg-[#8B4513] transition-all"
                                style={{ width: `${crop.confidencePct}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="mt-3.5 grid grid-cols-3 gap-2 border-t border-[#EFE8DF] pt-2.5 text-xs">
                          <div>
                            <p className="text-[10px] text-stone-500">
                              {isHi ? "अनुमानित उपज" : "Harvest"}
                            </p>
                            <p className="font-bold text-[#1A1A1A]">
                              {crop.estimatedFieldQuintals} Q
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-stone-500">
                              {isHi ? "मंडी भाव" : "Rate / Q"}
                            </p>
                            <p className="font-bold text-[#8B4513]">
                              ₹{crop.mandiPriceInrPerQ.toLocaleString()}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-stone-500">
                              {isHi ? "कुल मूल्य" : "Est. Value"}
                            </p>
                            <p className="font-bold text-[#0E3150]">
                              ₹{crop.estimatedValueInr.toLocaleString()}
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE8DF] pt-3 text-[11px] text-stone-500">
                <span>
                  {isHi ? "निःशुल्क लाइव डेटा स्रोत:" : "Free Live Data Sources:"}{" "}
                  {data.openSourceApis.join(" • ")}
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
