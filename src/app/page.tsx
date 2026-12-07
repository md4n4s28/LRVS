"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle,
  Clock,
  Crosshair,
  Database,
  FileBadge2,
  FileCheck,
  Gauge,
  Map as MapIcon,
  Play,
  Scale,
  Shield,
  ShieldCheck,
  Sparkles,
  Users,
  Wheat,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import ParcelMiniShape from "@/components/ParcelMiniShape";
import SearchBar, { type SearchFieldType } from "@/components/SearchBar";
import DigitalPassbookModal from "@/components/map/DigitalPassbookModal";
import {
  fetchPolygonsPage,
  fetchPortalStats,
  type PortalStats,
} from "@/lib/supabase";
import type { PolygonRecord } from "@/types/polygon";

interface KpiCardData {
  id: string;
  label: string;
  value: string;
  subtext: string;
  tone: "neutral" | "positive" | "negative";
  accent: string;
  icon: React.ComponentType<{ className?: string }>;
}

export default function HomePage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [polygons, setPolygons] = useState<PolygonRecord[]>([]);
  const [portalStats, setPortalStats] = useState<PortalStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableTab, setTableTab] = useState<"all" | "verified" | "highConf">("all");
  const [passbookTarget, setPassbookTarget] = useState<PolygonRecord | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchPolygonsPage({ limit: 50, offset: 0, includeGeometry: true }),
      fetchPortalStats(),
    ])
      .then(([pageRes, statsRes]) => {
        if (!active) return;
        setPolygons(pageRes.data);
        setPortalStats(statsRes);
      })
      .catch((err) => {
        console.error("Failed to fetch polygons:", err);
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to fetch polygon data"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => {
    const loaded = polygons.length;
    const total = portalStats?.totalCount ?? loaded;
    const verified =
      portalStats?.verifiedCount ??
      polygons.filter((p) => p.ground_truth === true).length;
    const crops =
      portalStats?.crops ??
      (Array.from(
        new Set(polygons.map((p) => p.crop_type).filter(Boolean))
      ) as string[]);
    const avgConfidence = portalStats?.avgConfidence ?? 0;
    const highConfCount = portalStats?.highConfCount ?? 0;
    const medConfCount = portalStats?.medConfCount ?? 0;
    const lowConfCount = portalStats?.lowConfCount ?? 0;
    const sampleSize = portalStats?.sampleSize || loaded || 1;
    const mappedAreaHa = polygons.reduce(
      (sum, p) => sum + (p.area_hectares ?? 0),
      0
    );

    return {
      loaded,
      total,
      verified,
      crops,
      avgConfidence,
      highConfCount,
      medConfCount,
      lowConfCount,
      sampleSize,
      mappedAreaHa,
    };
  }, [polygons, portalStats]);

  const spotlightParcel = useMemo(() => {
    if (polygons.length === 0) return null;
    return polygons.find((p) => p.ground_truth === true) ?? polygons[0];
  }, [polygons]);

  const displayedRows = useMemo(() => {
    if (tableTab === "verified") {
      return polygons.filter((p) => p.ground_truth === true).slice(0, 10);
    }
    if (tableTab === "highConf") {
      return [...polygons]
        .filter((p) => (p.confidence_mean ?? 0) >= 0.55)
        .sort((a, b) => (b.confidence_mean ?? 0) - (a.confidence_mean ?? 0))
        .slice(0, 10);
    }
    return polygons.slice(0, 10);
  }, [polygons, tableTab]);

  const kpis: KpiCardData[] = error
    ? [
        {
          id: "total",
          label: t("kpiTotal"),
          value: "—",
          subtext: "Unable to load",
          tone: "negative",
          accent: "border-t-red-500",
          icon: Database,
        },
        {
          id: "verified",
          label: t("kpiVerified"),
          value: "—",
          subtext: "Unable to load",
          tone: "negative",
          accent: "border-t-red-500",
          icon: ShieldCheck,
        },
        {
          id: "crops",
          label: t("kpiCrops"),
          value: "—",
          subtext: "Unable to load",
          tone: "negative",
          accent: "border-t-red-500",
          icon: Wheat,
        },
        {
          id: "confidence",
          label: t("kpiConfidence"),
          value: "—",
          subtext: "Unable to load",
          tone: "negative",
          accent: "border-t-red-500",
          icon: Gauge,
        },
      ]
    : [
        {
          id: "total",
          label: t("kpiTotal"),
          value: stats.total.toLocaleString(),
          subtext: `${stats.loaded} sampled • ${stats.mappedAreaHa.toFixed(1)} ha`,
          tone: "neutral",
          accent: "border-t-navy-600",
          icon: Database,
        },
        {
          id: "verified",
          label: t("kpiVerified"),
          value: stats.verified.toLocaleString(),
          subtext: `${
            stats.total > 0
              ? ((stats.verified / stats.total) * 100).toFixed(2)
              : "0.00"
          }% of total DB`,
          tone: "positive",
          accent: "border-t-gov-green-500",
          icon: ShieldCheck,
        },
        {
          id: "crops",
          label: t("kpiCrops"),
          value: stats.crops.length.toString(),
          subtext:
            stats.crops.length > 0
              ? stats.crops.slice(0, 3).join(", ")
              : "Pending tagging",
          tone: "neutral",
          accent: "border-t-gov-gold-500",
          icon: Wheat,
        },
        {
          id: "confidence",
          label: t("kpiConfidence"),
          value: `${stats.avgConfidence.toFixed(1)}%`,
          subtext: `${stats.highConfCount} high-conf parcels`,
          tone: stats.avgConfidence >= 50 ? "positive" : "neutral",
          accent: "border-t-indigo-500",
          icon: Gauge,
        },
      ];

  const quickActions = [
    {
      href: "/map-view",
      icon: MapIcon,
      title: t("qaMapTitle"),
      description: t("qaMapDesc"),
      color: "bg-gov-green-50 text-gov-green-600 group-hover:bg-gov-green-100",
    },
    {
      href: "/land-records",
      icon: FileCheck,
      title: t("qaRecordsTitle"),
      description: t("qaRecordsDesc"),
      color: "bg-navy-50 text-navy-600 group-hover:bg-navy-100",
    },
    {
      href: "/map-view?dispute=true",
      icon: AlertCircle,
      title: t("qaDisputeTitle"),
      description: t("qaDisputeDesc"),
      color: "bg-amber-50 text-amber-600 group-hover:bg-amber-100",
    },
    {
      href: "/map-view?gps=true",
      icon: Crosshair,
      title: t("qaGpsTitle"),
      description: t("qaGpsDesc"),
      color: "bg-indigo-50 text-indigo-600 group-hover:bg-indigo-100",
    },
  ];

  const handleSearch = (type: SearchFieldType, query: string) => {
    const params = new URLSearchParams();
    if (query) {
      params.set("field", type);
      params.set("q", query);
    }
    router.push(
      `/land-records${params.toString() ? `?${params.toString()}` : ""}`
    );
  };

  const verifiedPct =
    stats.total > 0 ? Math.min(100, (stats.verified / stats.total) * 100) : 0;
  const donutRadius = 32;
  const donutCirc = 2 * Math.PI * donutRadius;
  const donutStrokeDash = (verifiedPct / 100) * donutCirc;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Hero with Live Parcel Spotlight */}
      <section className="relative overflow-hidden bg-navy-900 pb-24 pt-12 lg:pt-14">
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)",
            backgroundSize: "34px 34px",
          }}
        />
        <div className="pointer-events-none absolute -top-32 left-1/3 h-96 w-[600px] -translate-x-1/2 rounded-full bg-gov-green-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-80 w-96 rounded-full bg-gov-gold-500/10 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-[1.25fr_0.75fr]">
            {/* Left Column: Title, Search, Sample Chips */}
            <div className="text-center lg:text-left">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-gov-green-500/30 bg-gov-green-500/10 px-4 py-1.5 text-xs font-semibold text-gov-green-400">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gov-green-400" />
                {t("heroBadge")}
                {portalStats
                  ? ` • ${portalStats.totalCount.toLocaleString()} Parcels`
                  : ""}
              </div>

              <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
                {t("heroTitle")}
              </h1>
              <p className="mt-2.5 text-lg font-medium text-navy-200 sm:text-xl">
                {t("heroSubtitle")}
              </p>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-navy-300 mx-auto lg:mx-0">
                {t("heroDesc")}
              </p>

              <div className="mt-7 flex justify-center lg:justify-start">
                <SearchBar
                  onSearch={handleSearch}
                  placeholder={t("searchPlaceholder")}
                  searchLabel={t("searchBtn")}
                />
              </div>

              {/* Quick Sample Query Chips */}
              <div className="mt-3.5 flex flex-wrap items-center justify-center lg:justify-start gap-2 text-xs">
                <span className="text-navy-400">Try:</span>
                {[
                  { label: "field_000000000", field: "polygonId" as const },
                  { label: "Rakesh Kumar", field: "ownerName" as const },
                  { label: "63640326250788", field: "bhoId" as const },
                ].map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => handleSearch(sample.field, sample.label)}
                    className="cursor-pointer rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[11px] text-navy-100 transition-colors hover:bg-white/15 hover:text-white"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
                {[
                  { icon: Shield, text: t("trustVerified") },
                  { icon: Clock, text: t("trustRealtime") },
                  { icon: Users, text: t("trustPublic") },
                ].map(({ icon: Icon, text }) => (
                  <div
                    key={text}
                    className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-navy-100"
                  >
                    <Icon className="h-3.5 w-3.5 text-gov-green-400" />
                    <span>{text}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Live Featured Parcel Spotlight */}
            <div className="rounded-2xl border border-white/15 bg-white/10 p-5 text-white shadow-2xl backdrop-blur-md">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gov-green-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  Live Verified Spotlight
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[10px] text-navy-200">
                  PostGIS • Supabase
                </span>
              </div>

              {loading || !spotlightParcel ? (
                <div className="py-8 text-center text-xs text-navy-300">
                  Loading live parcel preview...
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="flex items-center gap-4">
                    <ParcelMiniShape
                      wkt={spotlightParcel.geometry_wkt}
                      verified={Boolean(spotlightParcel.ground_truth)}
                      size={74}
                      className="border-white/20 bg-white/10"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-base font-bold text-white">
                        {spotlightParcel.polygon_id}
                      </p>
                      <p className="mt-0.5 truncate text-sm font-medium text-navy-100">
                        {spotlightParcel.owner_name || t("unassigned")}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-navy-300">
                        Bhoomi ID: {spotlightParcel.bho_id || "—"}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-white/5 p-2.5 border border-white/10">
                      <p className="text-xs font-bold tabular-nums text-white">
                        {spotlightParcel.area_hectares
                          ? `${spotlightParcel.area_hectares.toFixed(2)} ha`
                          : "—"}
                      </p>
                      <p className="text-[10px] text-navy-300">Area</p>
                    </div>
                    <div className="rounded-xl bg-white/5 p-2.5 border border-white/10">
                      <p className="text-xs font-bold tabular-nums text-gov-green-400">
                        {typeof spotlightParcel.confidence_mean === "number"
                          ? `${Math.round(spotlightParcel.confidence_mean * 100)}%`
                          : "—"}
                      </p>
                      <p className="text-[10px] text-navy-300">Confidence</p>
                    </div>
                    <div className="rounded-xl bg-white/5 p-2.5 border border-white/10">
                      <p className="text-xs font-bold text-gov-gold-400">
                        {spotlightParcel.ground_truth ? "Verified" : "Pending"}
                      </p>
                      <p className="text-[10px] text-navy-300">Status</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Link
                      href={`/map-view?parcel=${encodeURIComponent(
                        spotlightParcel.polygon_id
                      )}`}
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-gov-green-600 px-3 py-2.5 text-xs font-bold text-white no-underline transition-colors hover:bg-gov-green-500"
                    >
                      <MapIcon className="h-3.5 w-3.5" />
                      Inspect on Map
                    </Link>
                    <button
                      type="button"
                      onClick={() => setPassbookTarget(spotlightParcel)}
                      className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-xs font-bold text-white transition-colors hover:bg-white/20"
                    >
                      <FileBadge2 className="h-3.5 w-3.5" />
                      {t("passbookBtn")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* KPI Bento Cards */}
      <section className="relative z-10 -mt-12 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {error && (
          <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 shadow-sm sm:text-sm">
            <strong>Supabase Connection Issue:</strong> {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {loading
            ? Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
                >
                  <div className="skeleton-pulse mb-3 h-4 w-24 rounded bg-gray-200" />
                  <div className="skeleton-pulse mb-2 h-8 w-20 rounded bg-gray-200" />
                  <div className="skeleton-pulse h-3 w-28 rounded bg-gray-200" />
                </div>
              ))
            : kpis.map((card) => {
                const Icon = card.icon;
                const toneColor =
                  card.tone === "positive"
                    ? "text-gov-green-600"
                    : card.tone === "negative"
                    ? "text-red-600"
                    : "text-gray-500";
                return (
                  <article
                    key={card.id}
                    className={`group rounded-2xl border border-gray-200 border-t-4 ${card.accent} bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-50 text-navy-700 transition-colors group-hover:bg-navy-100">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className={`text-right text-xs font-semibold ${toneColor}`}>
                        {card.subtext}
                      </span>
                    </div>
                    <div className="mt-4">
                      <p className="text-2xl font-bold tabular-nums text-gray-900">
                        {card.value}
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-gray-500">
                        {card.label}
                      </p>
                    </div>
                  </article>
                );
              })}
        </div>

        {/* Analytics & Interactive Demo Row */}
        {!loading && !error && stats.loaded > 0 && (
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-600">
                  <BarChart3 className="h-4 w-4 text-navy-600" />
                  <span>
                    Geospatial Telemetry ({stats.sampleSize} sampled •{" "}
                    {stats.mappedAreaHa.toFixed(1)} ha /{" "}
                    {((stats.mappedAreaHa * 10000) / 2529.29).toFixed(0)} bigha)
                  </span>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-center">
                <div className="flex items-center gap-4">
                  <div className="relative h-20 w-20 shrink-0">
                    <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
                      <circle
                        cx="40"
                        cy="40"
                        r={donutRadius}
                        stroke="#e5e7eb"
                        strokeWidth="8"
                        fill="none"
                      />
                      <circle
                        cx="40"
                        cy="40"
                        r={donutRadius}
                        stroke="#16a34a"
                        strokeWidth="8"
                        strokeLinecap="round"
                        fill="none"
                        strokeDasharray={`${Math.max(donutStrokeDash, 3)} ${donutCirc}`}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-xs font-bold tabular-nums text-gray-900">
                        {verifiedPct.toFixed(1)}%
                      </span>
                      <span className="text-[9px] text-gray-400">Verified</span>
                    </div>
                  </div>
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-gray-800">
                      Ground Truth Audit
                    </p>
                    <p className="text-gray-500">
                      <span className="font-bold text-gov-green-600">
                        {stats.verified}
                      </span>{" "}
                      verified •{" "}
                      <span className="font-bold text-gray-700">
                        {(stats.total - stats.verified).toLocaleString()}
                      </span>{" "}
                      pending
                    </p>
                  </div>
                </div>

                <div className="flex-1 space-y-2 border-t border-gray-100 pt-3 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
                    <span className="font-semibold text-gray-700">
                      AI Boundary Confidence Tiers
                    </span>
                    <span className="font-mono text-[11px] text-gray-500">
                      Mean: {stats.avgConfidence.toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-gray-100">
                    <div
                      className="bg-gov-green-500 transition-all"
                      style={{
                        width: `${(stats.highConfCount / stats.sampleSize) * 100}%`,
                      }}
                    />
                    <div
                      className="bg-amber-400 transition-all"
                      style={{
                        width: `${(stats.medConfCount / stats.sampleSize) * 100}%`,
                      }}
                    />
                    <div
                      className="bg-rose-400 transition-all"
                      style={{
                        width: `${(stats.lowConfCount / stats.sampleSize) * 100}%`,
                      }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-3 text-[11px] text-gray-600">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-gov-green-500" />
                      High ≥60%: <strong>{stats.highConfCount}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-amber-400" />
                      Med 45–59%: <strong>{stats.medConfCount}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-rose-400" />
                      Low &lt;45%: <strong>{stats.lowConfCount}</strong>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-navy-200 bg-gradient-to-br from-navy-900 to-navy-800 p-5 text-white shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gov-green-400">
                <Sparkles className="h-4 w-4" />
                <span>Interactive Demo Scenarios</span>
              </div>
              <p className="mt-1 text-xs text-navy-200">
                Jump directly into live workflows:
              </p>
              <div className="mt-3 space-y-2">
                <Link
                  href="/map-view?demo=verified"
                  className="flex items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white no-underline transition-colors hover:bg-white/15"
                >
                  <span className="flex items-center gap-2">
                    <Play className="h-3.5 w-3.5 text-gov-green-400" />
                    Verified Parcel + Passbook
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-navy-300" />
                </Link>
                <Link
                  href="/map-view?demo=conflict"
                  className="flex items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white no-underline transition-colors hover:bg-white/15"
                >
                  <span className="flex items-center gap-2">
                    <Scale className="h-3.5 w-3.5 text-amber-400" />
                    Auto Boundary Conflict Check
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-navy-300" />
                </Link>
                <Link
                  href="/map-view?gps=true"
                  className="flex items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white no-underline transition-colors hover:bg-white/15"
                >
                  <span className="flex items-center gap-2">
                    <Crosshair className="h-3.5 w-3.5 text-sky-400" />
                    Live GPS Field Matcher RPC
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-navy-300" />
                </Link>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Quick Actions */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <h2 className="text-lg font-bold text-gray-900">{t("quickActions")}</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {quickActions.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.title}
                href={item.href}
                className="group flex items-center gap-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm no-underline transition-all hover:-translate-y-0.5 hover:border-navy-200 hover:shadow-md"
              >
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-colors ${item.color}`}
                >
                  <Icon className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-gray-900">
                    {item.title}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-gray-500">
                    {item.description}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-gray-300 transition-transform group-hover:translate-x-1 group-hover:text-navy-600" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* Recent Polygons Table with Quick Filter Tabs */}
      <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              {t("recentPolygons")}
            </h2>
            <p className="text-sm text-gray-500">
              {t("recentSubtitle")} ({displayedRows.length} /{" "}
              {stats.total.toLocaleString()})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border border-gray-200 bg-white p-1 shadow-xs">
              {(
                [
                  { id: "all", label: "All Sample" },
                  { id: "verified", label: "Verified Only" },
                  { id: "highConf", label: "High Conf ≥55%" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTableTab(tab.id)}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    tableTab === tab.id
                      ? "bg-navy-700 text-white"
                      : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <Link
              href="/map-view"
              className="flex items-center gap-1.5 rounded-xl border border-navy-200 bg-navy-50 px-3.5 py-2 text-xs font-semibold text-navy-700 no-underline transition-colors hover:bg-navy-100 sm:text-sm"
            >
              {t("viewAllOnMap")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50/90">
                  <th className="px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                    {t("colPolygonId")}
                  </th>
                  <th className="px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                    {t("colOwner")}
                  </th>
                  <th className="hidden md:table-cell px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                    {t("colCrop")}
                  </th>
                  <th className="hidden lg:table-cell px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                    {t("colArea")}
                  </th>
                  <th className="hidden sm:table-cell px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                    {t("colConfidence")}
                  </th>
                  <th className="px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                    {t("colGroundTruth")}
                  </th>
                  <th className="px-4 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-gray-500">
                    {t("colActions")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading
                  ? Array.from({ length: 5 }).map((_, rowIdx) => (
                      <tr key={rowIdx}>
                        {Array.from({ length: 7 }).map((__, colIdx) => (
                          <td key={colIdx} className="px-4 py-4">
                            <div
                              className="skeleton-pulse h-4 rounded bg-gray-200"
                              style={{
                                width: `${55 + ((rowIdx * 9 + colIdx * 11) % 35)}%`,
                              }}
                            />
                          </td>
                        ))}
                      </tr>
                    ))
                  : displayedRows.map((poly) => {
                      const confPct =
                        typeof poly.confidence_mean === "number"
                          ? Math.round(poly.confidence_mean * 100)
                          : null;
                      const bigha = poly.area_sq_m
                        ? (poly.area_sq_m / 2529.29).toFixed(2)
                        : null;
                      return (
                        <tr
                          key={poly.polygon_id}
                          className="transition-colors hover:bg-navy-50/50"
                        >
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-3">
                              <ParcelMiniShape
                                wkt={poly.geometry_wkt}
                                verified={Boolean(poly.ground_truth)}
                                size={38}
                              />
                              <div>
                                <p className="font-mono text-sm font-semibold text-gray-900">
                                  {poly.polygon_id}
                                </p>
                                <p className="font-mono text-xs text-gray-500">
                                  Bhoomi: {poly.bho_id || "N/A"}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="text-sm font-medium text-gray-900">
                              {poly.owner_name || t("unassigned")}
                            </p>
                          </td>
                          <td className="hidden md:table-cell px-4 py-3.5">
                            <span className="inline-flex items-center gap-1.5 text-sm capitalize text-gray-800">
                              <Wheat className="h-3.5 w-3.5 text-amber-500" />
                              {poly.crop_type || "Unassigned"}
                            </span>
                          </td>
                          <td className="hidden lg:table-cell px-4 py-3.5 tabular-nums">
                            {poly.area_hectares && poly.area_hectares > 0 ? (
                              <div>
                                <p className="text-sm font-semibold text-gray-800">
                                  {poly.area_hectares.toFixed(2)} ha
                                </p>
                                {bigha && (
                                  <p className="text-[11px] text-gray-400">
                                    {bigha} bigha
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-gray-400">—</span>
                            )}
                          </td>
                          <td className="hidden sm:table-cell px-4 py-3.5">
                            {confPct !== null ? (
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-16 overflow-hidden rounded-full bg-gray-200">
                                  <div
                                    className={`h-full rounded-full ${
                                      confPct >= 60
                                        ? "bg-gov-green-500"
                                        : "bg-amber-500"
                                    }`}
                                    style={{ width: `${Math.min(confPct, 100)}%` }}
                                  />
                                </div>
                                <span className="text-xs font-semibold tabular-nums text-gray-700">
                                  {confPct}%
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-gray-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            {poly.ground_truth ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-green-700">
                                <CheckCircle className="h-3 w-3" />
                                {t("verified")}
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full border border-gray-200 bg-gray-50 px-2.5 py-0.5 text-xs font-semibold text-gray-500">
                                {t("pending")}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPassbookTarget(poly)}
                                title={t("passbookBtn")}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 transition-colors hover:border-navy-300 hover:bg-navy-50 hover:text-navy-700"
                              >
                                <FileBadge2 className="h-3.5 w-3.5" />
                                <span className="hidden xl:inline">Passbook</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  router.push(
                                    `/map-view?parcel=${encodeURIComponent(
                                      poly.polygon_id
                                    )}`
                                  )
                                }
                                title={t("viewOnMap")}
                                aria-label={`View ${poly.polygon_id} on map`}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-700 transition-colors hover:border-gov-green-300 hover:bg-gov-green-50 hover:text-gov-green-700"
                              >
                                <MapIcon className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Map</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {passbookTarget && (
        <DigitalPassbookModal
          polygon={passbookTarget}
          onClose={() => setPassbookTarget(null)}
        />
      )}
    </div>
  );
}
