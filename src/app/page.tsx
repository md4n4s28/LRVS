"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileBadge2,
  FileCheck2,
  FileSearch,
  Globe,
  Landmark,
  Layers,
  LocateFixed,
  MapPinned,
  Scale,
  ShieldCheck,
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

export default function HomePage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [polygons, setPolygons] = useState<PolygonRecord[]>([]);
  const [portalStats, setPortalStats] = useState<PortalStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableTab, setTableTab] = useState<"all" | "verified" | "highConf">("all");
  const [passbookTarget, setPassbookTarget] = useState<PolygonRecord | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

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
            err instanceof Error ? err.message : "Failed to load land records"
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

  const totalCount = portalStats?.totalCount ?? polygons.length;
  const sampleVerifiedParcel = useMemo(
    () => polygons.find((p) => p.ground_truth === true) ?? polygons[0] ?? null,
    [polygons]
  );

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

  // Uniform institutional quick-access cards (no duplicate Citizen Desk box!)
  const quickServices = [
    {
      href: "/map-view",
      icon: MapPinned,
      title: t("svcMapTitle"),
      subtitle: t("svcMapSub"),
    },
    {
      href: "/land-records",
      icon: FileSearch,
      title: t("svcRecordsTitle"),
      subtitle: t("svcRecordsSub"),
    },
    {
      onClick: () =>
        sampleVerifiedParcel
          ? setPassbookTarget(sampleVerifiedParcel)
          : router.push("/land-records"),
      icon: FileBadge2,
      title: t("svcPassbookTitle"),
      subtitle: t("svcPassbookSub"),
    },
    {
      href: "/map-view?dispute=true",
      icon: Scale,
      title: t("svcDisputeTitle"),
      subtitle: t("svcDisputeSub"),
    },
    {
      href: "/map-view?gps=true",
      icon: LocateFixed,
      title: t("svcGpsTitle"),
      subtitle: t("svcGpsSub"),
    },
  ];

  const portalHighlights = [
    {
      icon: Layers,
      title: t("p1Title"),
      description: t("p1Desc"),
    },
    {
      icon: FileCheck2,
      title: t("p2Title"),
      description: t("p2Desc"),
    },
    {
      icon: Clock,
      title: t("p3Title"),
      description: t("p3Desc"),
    },
    {
      icon: Globe,
      title: t("p4Title"),
      description: t("p4Desc"),
    },
  ];

  const faqs = [
    { q: t("faq1Q"), a: t("faq1A") },
    { q: t("faq2Q"), a: t("faq2A") },
    { q: t("faq3Q"), a: t("faq3A") },
    { q: t("faq4Q"), a: t("faq4A") },
  ];

  return (
    <div id="main-content" className="min-h-screen bg-[#FAF7F2] text-stone-900">
      {/* Section 1: Apuni Sarkar Warm Cream Hero Blending into Agricultural Field Backdrop */}
      <section className="relative overflow-hidden border-b border-[#E5DDD3] bg-[#FBF7F2]">
        {/* Right-aligned sunlit farmland backdrop image with smooth warm cream feather */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-full lg:w-[60%] bg-cover bg-center opacity-35 lg:opacity-95"
          style={{ backgroundImage: "url('/images/hero-fields.jpg')" }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#FBF7F2] via-[#FBF7F2]/92 via-45% to-[#FBF7F2]/20"
        />

        <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6 lg:px-8 lg:pb-24 lg:pt-14">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#DFD5C7] bg-white/95 px-3.5 py-1 text-xs font-medium text-[#723814] shadow-xs">
              <Landmark className="h-3.5 w-3.5 text-[#8B4513]" strokeWidth={1.75} />
              <span>{t("heroBadge")}</span>
            </div>

            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#1A1A1A] sm:text-5xl">
              {t("heroTitle")}
            </h1>
            <p className="mt-2 text-lg font-medium text-[#8B4513] sm:text-xl">
              {t("heroSubtitle")}
            </p>
            <p className="mt-2.5 text-sm leading-relaxed text-stone-700">
              {t("heroDesc")}
            </p>

            {/* Clean Uniform Guarantee Badges */}
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-stone-700">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#8B4513]" strokeWidth={1.75} />
                {t("trustVerified")}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Award className="h-4 w-4 text-[#8B4513]" strokeWidth={1.75} />
                {t("certTitleShort")}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#15803D]" strokeWidth={1.75} />
                {totalCount > 0
                  ? `${totalCount.toLocaleString()} ${t("parcelsIndexedSuffix")}`
                  : t("trustPublic")}
              </span>
            </div>

            {/* Search Input */}
            <div className="mt-6">
              <SearchBar
                onSearch={handleSearch}
                placeholder={t("searchPlaceholder")}
                searchLabel={t("searchBtn")}
              />
            </div>

            {/* Quick Example Lookup Links */}
            <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-stone-600">
              <span>{t("sampleSearchLabel")}</span>
              {[
                { label: "field_000000000", field: "polygonId" as const },
                { label: "Rakesh Kumar", field: "ownerName" as const },
                { label: "63640326250788", field: "bhoId" as const },
              ].map((sample, idx) => (
                <React.Fragment key={sample.label}>
                  {idx > 0 && <span className="text-stone-400">•</span>}
                  <button
                    type="button"
                    onClick={() => handleSearch(sample.field, sample.label)}
                    className="cursor-pointer font-mono text-[#8B4513] underline underline-offset-2 hover:text-[#5C2D0C]"
                  >
                    {sample.label}
                  </button>
                </React.Fragment>
              ))}
            </div>

            {/* Signature Primary & Secondary Portal Actions */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/map-view"
                className="inline-flex items-center gap-2 rounded-md bg-[#8B4513] px-5 py-2.5 text-sm font-semibold text-white no-underline shadow-xs transition-colors hover:bg-[#723814]"
              >
                <MapPinned className="h-4 w-4" strokeWidth={1.8} />
                {t("openGisMapBtn")}
              </Link>
              <Link
                href="/land-records"
                className="inline-flex items-center gap-2 rounded-md border border-[#C9B9A6] bg-[#F5EDE3] px-5 py-2.5 text-sm font-semibold text-[#723814] no-underline transition-colors hover:bg-[#EDE0D1]"
              >
                {t("exploreLandRecordsBtn")}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Quick Action Citizen Tiles */}
      <section className="relative z-10 -mt-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
          {quickServices.map((item) => {
            const Icon = item.icon;
            const inner = (
              <div className="group flex h-full flex-col items-center rounded-md border border-[#E5DDD3] bg-white px-4 py-5 text-center shadow-sm transition-all hover:border-[#8B4513] hover:shadow-md">
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#E5DDD3] bg-[#FBF5EE] text-[#8B4513] transition-colors group-hover:bg-[#8B4513] group-hover:text-white">
                  <Icon className="h-5 w-5" strokeWidth={1.65} />
                </div>
                <p className="mt-3 text-sm font-semibold text-[#1A1A1A]">
                  {item.title}
                </p>
                <p className="mt-1 text-xs text-stone-500">{item.subtitle}</p>
              </div>
            );

            if (item.href) {
              return (
                <Link key={item.title} href={item.href} className="no-underline">
                  {inner}
                </Link>
              );
            }

            return (
              <button
                key={item.title}
                type="button"
                onClick={item.onClick}
                className="cursor-pointer text-left"
              >
                {inner}
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 3: Key Portal Features Band */}
      <section className="mt-10 border-y border-[#E5DDD3] bg-white py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-col gap-1 border-b border-[#EFE8DF] pb-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#1A1A1A]">
                {t("pillarsHeading")}
              </h2>
              <p className="text-xs text-stone-600">{t("pillarsSub")}</p>
            </div>
            {totalCount > 0 && (
              <span className="text-xs font-semibold text-[#8B4513]">
                {totalCount.toLocaleString()} {t("registeredParcelsSuffix")}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {portalHighlights.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-md border border-[#E5DDD3] bg-[#FAF7F2]/60 p-5"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded border border-[#E5DDD3] bg-white text-[#8B4513]">
                    <Icon className="h-5 w-5" strokeWidth={1.65} />
                  </div>
                  <h3 className="mt-3.5 text-sm font-bold text-[#1A1A1A]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 4: Registered Field Polygons Ledger */}
      <section className="mx-auto max-w-7xl px-4 py-10 pb-14 sm:px-6 lg:px-8">
        {error && (
          <div className="mb-4 rounded border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-800 sm:text-sm">
            <strong>Notice:</strong> {error}
          </div>
        )}

        <div className="rounded-md border border-[#E5DDD3] bg-white shadow-xs">
          <div className="flex flex-col gap-3 border-b border-[#E5DDD3] bg-[#FAF6F0] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-[#1A1A1A]">
                {t("recentPolygons")}
              </h2>
              <p className="text-xs text-stone-600">
                {t("showingWord")} {displayedRows.length} {t("ofWord")}{" "}
                {totalCount > 0 ? totalCount.toLocaleString() : "—"}{" "}
                {t("registeredRecordsSuffix")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded border border-[#DFD5C7] bg-white p-0.5">
                {(
                  [
                    { id: "all", label: t("tabAll") },
                    { id: "verified", label: t("tabVerified") },
                    { id: "highConf", label: t("tabHighConf") },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTableTab(tab.id)}
                    className={`cursor-pointer rounded px-3 py-1 text-xs font-medium transition-colors ${
                      tableTab === tab.id
                        ? "bg-[#8B4513] text-white"
                        : "text-stone-600 hover:text-[#1A1A1A]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <Link
                href="/land-records"
                className="inline-flex items-center gap-1 rounded border border-[#8B4513] bg-white px-3 py-1.5 text-xs font-semibold text-[#8B4513] no-underline transition-colors hover:bg-[#8B4513] hover:text-white"
              >
                {t("fullDirectoryBtn")}
              </Link>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-[#E5DDD3] bg-[#FAF7F2]">
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                    {t("colPolygonId")}
                  </th>
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                    {t("colOwner")}
                  </th>
                  <th className="hidden md:table-cell px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                    {t("colCrop")}
                  </th>
                  <th className="hidden lg:table-cell px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                    {t("colArea")}
                  </th>
                  <th className="hidden sm:table-cell px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                    {t("colConfidence")}
                  </th>
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                    {t("colGroundTruth")}
                  </th>
                  <th className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                    {t("colActions")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE8DF] text-sm">
                {loading
                  ? Array.from({ length: 6 }).map((_, rowIdx) => (
                      <tr key={rowIdx}>
                        {Array.from({ length: 7 }).map((__, colIdx) => (
                          <td key={colIdx} className="px-4 py-3.5">
                            <div
                              className="skeleton-pulse h-3.5 rounded bg-stone-200"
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
                        <tr key={poly.polygon_id} className="hover:bg-[#FAF7F2]">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <ParcelMiniShape
                                wkt={poly.geometry_wkt}
                                verified={Boolean(poly.ground_truth)}
                                size={34}
                                className="border-[#E5DDD3] bg-[#FAF7F2]"
                              />
                              <div>
                                <p className="font-mono text-xs font-semibold text-[#1A1A1A]">
                                  {poly.polygon_id}
                                </p>
                                <p className="font-mono text-[11px] text-stone-500">
                                  Bhoomi ID: {poly.bho_id || "N/A"}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-stone-800">
                            {poly.owner_name || t("unassigned")}
                          </td>
                          <td className="hidden md:table-cell px-4 py-3 capitalize text-stone-700">
                            {poly.crop_type || t("unassignedCrop")}
                          </td>
                          <td className="hidden lg:table-cell px-4 py-3 tabular-nums">
                            {poly.area_hectares && poly.area_hectares > 0 ? (
                              <div>
                                <p className="font-medium text-stone-900">
                                  {poly.area_hectares.toFixed(2)} ha
                                </p>
                                {bigha && (
                                  <p className="text-[11px] text-stone-500">
                                    {bigha} bigha
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-stone-400">—</span>
                            )}
                          </td>
                          <td className="hidden sm:table-cell px-4 py-3">
                            {confPct !== null ? (
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-14 overflow-hidden rounded-full bg-stone-200">
                                  <div
                                    className={`h-full ${
                                      confPct >= 60
                                        ? "bg-[#15803D]"
                                        : "bg-[#D97706]"
                                    }`}
                                    style={{ width: `${Math.min(confPct, 100)}%` }}
                                  />
                                </div>
                                <span className="text-xs font-medium tabular-nums text-stone-700">
                                  {confPct}%
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-stone-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold">
                            {poly.ground_truth ? (
                              <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[#15803D]">
                                <CheckCircle2 className="h-3 w-3" />
                                {t("verified")}
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded border border-stone-200 bg-stone-100 px-2 py-0.5 text-stone-600">
                                {t("pending")}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right text-xs">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPassbookTarget(poly)}
                                className="cursor-pointer rounded border border-[#D6CEC2] bg-white px-2.5 py-1 font-medium text-stone-700 transition-colors hover:border-[#8B4513] hover:text-[#8B4513]"
                              >
                                {t("passbookShort")}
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
                                className="cursor-pointer rounded bg-[#8B4513] px-2.5 py-1 font-medium text-white transition-colors hover:bg-[#723814]"
                              >
                                {t("mapShort")}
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

      {/* Section 5: Citizen Frequently Asked Questions (Apuni Sarkar Style) */}
      <section className="border-t border-[#E5DDD3] bg-white py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-5 border-b border-[#EFE8DF] pb-3">
            <h2 className="text-lg font-bold text-[#1A1A1A]">
              {t("faqHeading")}
            </h2>
            <p className="text-xs text-stone-600">{t("faqSub")}</p>
          </div>

          <div className="divide-y divide-[#E5DDD3] rounded-md border border-[#E5DDD3] bg-[#FAF7F2]/50">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#FAF6F0]"
                  >
                    <span className="text-sm font-semibold text-[#1A1A1A]">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#8B4513] transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-[#EFE8DF] bg-white px-5 py-3.5 text-xs leading-relaxed text-stone-700 sm:text-sm">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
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
