"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle, ChevronDown, Search, Wheat } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import ParcelMiniShape from "@/components/ParcelMiniShape";
import { computeAreaHectares } from "@/lib/wkt";
import type { PolygonRecord } from "@/types/polygon";

interface PolygonSidebarProps {
  polygons: PolygonRecord[];
  totalCount: number | null;
  selectedPolygonId: string | null;
  onPolygonSelect: (polygonId: string) => void;
  onLoadMore: (batchSize?: number) => void;
  hasMore?: boolean;
  loadingMore?: boolean;
}

export default function PolygonSidebar({
  polygons,
  totalCount,
  selectedPolygonId,
  onPolygonSelect,
  onLoadMore,
  hasMore = false,
  loadingMore = false,
}: PolygonSidebarProps) {
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const [cropFilter, setCropFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "verified" | "unverified">(
    "all"
  );
  const [sortBy, setSortBy] = useState<"id" | "confDesc" | "areaDesc">("id");

  const cropTypes = useMemo(
    () =>
      Array.from(
        new Set(polygons.map((p) => p.crop_type).filter(Boolean))
      ) as string[],
    [polygons]
  );

  const filtered = useMemo(() => {
    const base = polygons.filter((p) => {
      if (search) {
        const q = search.toLowerCase();
        const match =
          p.polygon_id.toLowerCase().includes(q) ||
          (p.owner_name || "").toLowerCase().includes(q) ||
          (p.crop_type || "").toLowerCase().includes(q) ||
          (p.bho_id || "").toLowerCase().includes(q);
        if (!match) return false;
      }
      if (cropFilter !== "all" && p.crop_type !== cropFilter) return false;
      if (statusFilter === "verified" && p.ground_truth !== true) return false;
      if (statusFilter === "unverified" && p.ground_truth === true) return false;
      return true;
    });

    if (sortBy === "confDesc") {
      return [...base].sort(
        (a, b) => (b.confidence_mean ?? -1) - (a.confidence_mean ?? -1)
      );
    }
    if (sortBy === "areaDesc") {
      return [...base].sort(
        (a, b) => (b.area_hectares ?? 0) - (a.area_hectares ?? 0)
      );
    }
    return base;
  }, [polygons, search, cropFilter, statusFilter, sortBy]);

  const effectiveTotal = totalCount ?? polygons.length;
  const rawPct = effectiveTotal > 0 ? (polygons.length / effectiveTotal) * 100 : 0;
  const loadedPctLabel =
    rawPct === 0 ? "0%" : rawPct < 1 ? `${rawPct.toFixed(1)}%` : `${Math.round(rawPct)}%`;
  const loadedPctWidth = Math.min(100, Math.max(rawPct > 0 ? 2 : 0, rawPct));

  return (
    <aside className="flex h-full w-full flex-col border-r border-[#E5DDD3] bg-white">
      <div className="border-b border-[#E5DDD3] bg-[#FAF6F0] px-4 py-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#1A1A1A]">
            {t("mapSidebarTitle")}
          </h2>
          <span className="rounded border border-[#DFD5C7] bg-white px-2 py-0.5 text-[10px] font-bold text-[#8B4513] tabular-nums">
            {polygons.length} / {effectiveTotal.toLocaleString()}
          </span>
        </div>

        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
          <div
            className="h-full rounded-full bg-gov-green-500 transition-all duration-300"
            style={{ width: `${loadedPctWidth}%` }}
          />
        </div>
        <p className="mt-1 text-[11px] text-gray-500">
          {filtered.length} matching shown ({loadedPctLabel} loaded)
        </p>

        <div className="relative mt-3">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("sidebarSearchPlaceholder")}
            aria-label="Search polygons"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2 pl-9 pr-3 text-sm text-gray-900 placeholder-gray-400 outline-none focus:border-[#8B4513] focus:bg-white"
          />
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          <div className="relative">
            <select
              value={cropFilter}
              onChange={(e) => setCropFilter(e.target.value)}
              aria-label="Filter by crop type"
              className="w-full appearance-none rounded-lg border border-gray-200 bg-gray-50 py-1.5 pl-2.5 pr-6 text-[11px] text-gray-700 outline-none focus:border-navy-500"
            >
              <option value="all">{t("allCrops")}</option>
              {cropTypes.map((c) => (
                <option key={c} value={c}>
                  {c.charAt(0).toUpperCase() + c.slice(1)}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
          </div>

          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as "all" | "verified" | "unverified"
                )
              }
              aria-label="Filter by ground truth"
              className="w-full appearance-none rounded-lg border border-gray-200 bg-gray-50 py-1.5 pl-2.5 pr-6 text-[11px] text-gray-700 outline-none focus:border-navy-500"
            >
              <option value="all">{t("statusAllOpt")}</option>
              <option value="verified">{t("verified")}</option>
              <option value="unverified">{t("pending")}</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
          </div>

          <div className="relative">
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as "id" | "confDesc" | "areaDesc")
              }
              aria-label="Sort polygons"
              className="w-full appearance-none rounded-lg border border-gray-200 bg-gray-50 py-1.5 pl-2.5 pr-6 text-[11px] text-gray-700 outline-none focus:border-[#8B4513]"
            >
              <option value="id">{t("sortIdOpt")}</option>
              <option value="confDesc">{t("sortConfOpt")}</option>
              <option value="areaDesc">{t("sortAreaOpt")}</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="custom-scrollbar flex-1 overflow-y-auto">
        {filtered.map((poly) => {
          const selected = poly.polygon_id === selectedPolygonId;
          const verified = poly.ground_truth === true;
          const areaHa =
            poly.area_hectares ?? computeAreaHectares(poly.geometry_wkt);
          const confPct =
            typeof poly.confidence_mean === "number"
              ? Math.round(poly.confidence_mean * 100)
              : null;

          return (
            <button
              key={poly.polygon_id}
              type="button"
              onClick={() => onPolygonSelect(poly.polygon_id)}
              aria-pressed={selected}
              className={`w-full cursor-pointer border-b border-[#EFE8DF] border-l-4 px-4 py-3 text-left transition-colors ${
                selected
                  ? "border-l-[#8B4513] bg-[#FBF5EE]"
                  : "border-l-transparent hover:bg-[#FAF7F2]"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2.5">
                  <ParcelMiniShape
                    wkt={poly.geometry_wkt}
                    verified={verified}
                    size={34}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-bold text-gray-900">
                      {poly.polygon_id}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-gray-600">
                      {poly.owner_name || (
                        <span className="italic text-gray-400">
                          {t("unassigned")}
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                {verified ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2 py-0.5 text-[10px] font-semibold text-green-700">
                    <CheckCircle className="h-3 w-3" />
                    {t("verified")}
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-[10px] font-medium text-gray-500">
                    {t("pending")}
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-6 text-[11px] text-gray-500">
                {areaHa > 0 && (
                  <span className="font-semibold tabular-nums text-gray-700">
                    {areaHa.toFixed(2)} ha
                  </span>
                )}
                {confPct !== null && (
                  <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-600">
                    {confPct}%
                  </span>
                )}
                {poly.crop_type && (
                  <span className="inline-flex items-center gap-1 capitalize">
                    <Wheat className="h-3 w-3 text-amber-500" />
                    {poly.crop_type}
                  </span>
                )}
              </div>
            </button>
          );
        })}

        {filtered.length === 0 && (
          <div className="px-4 py-10 text-center text-sm text-gray-500">
            {t("noMatchSidebar")}
          </div>
        )}

        {hasMore && (
          <div className="grid grid-cols-2 gap-2 p-3 border-t border-[#E5DDD3] bg-[#FAF6F0]">
            <button
              type="button"
              onClick={() => onLoadMore(60)}
              disabled={loadingMore}
              className="cursor-pointer rounded border border-[#D6CEC2] bg-white px-3 py-2 text-xs font-semibold text-[#723814] transition-colors hover:bg-[#F3EAE0] disabled:opacity-50"
            >
              {loadingMore ? t("loading") : t("loadMore60")}
            </button>
            <button
              type="button"
              onClick={() => onLoadMore(240)}
              disabled={loadingMore}
              className="cursor-pointer rounded bg-[#8B4513] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#723814] disabled:opacity-50"
            >
              {loadingMore ? t("loading") : t("loadMore240")}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
