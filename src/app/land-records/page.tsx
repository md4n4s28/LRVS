"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDownUp,
  Check,
  CheckCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  FileBadge2,
  FileJson,
  FileSearch,
  Gauge,
  Landmark,
  LayoutGrid,
  MapPin,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  TableProperties,
  User,
  Wheat,
  X,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import ParcelMiniShape from "@/components/ParcelMiniShape";
import SearchBar, { type SearchFieldType } from "@/components/SearchBar";
import DigitalPassbookModal from "@/components/map/DigitalPassbookModal";
import { fetchPolygonsPage } from "@/lib/supabase";
import {
  buildGeoJsonCollection,
  computeAreaHectares,
  computeAreaSqMeters,
  sha256Hex,
} from "@/lib/wkt";
import type { PolygonQueryOptions, PolygonRecord } from "@/types/polygon";

const PAGE_SIZE = 50;

function RecordDetailModal({
  record,
  onClose,
  onViewMap,
  onOpenPassbook,
}: {
  record: PolygonRecord;
  onClose: () => void;
  onViewMap: (id: string) => void;
  onOpenPassbook: (record: PolygonRecord) => void;
}) {
  const { t } = useLanguage();
  const [hash, setHash] = useState<string>("Computing...");
  const [copiedCoords, setCopiedCoords] = useState(false);

  useEffect(() => {
    let active = true;
    const payload = `${record.polygon_id}-${record.owner_name || ""}-${
      record.centroid_x || 0
    }-${record.centroid_y || 0}-VERIFIED`;
    sha256Hex(payload).then((hex) => {
      if (active) setHash(hex);
    });
    return () => {
      active = false;
    };
  }, [record]);

  const areaSqM = record.area_sq_m ?? computeAreaSqMeters(record.geometry_wkt);
  const areaHa = record.area_hectares ?? computeAreaHectares(record.geometry_wkt);
  const areaAcres = areaHa * 2.47105;
  const areaBigha = areaSqM / 2529.29;

  const confBars = [
    { label: "Mean", val: record.confidence_mean },
    { label: "Median", val: record.confidence_median },
    { label: "Min", val: record.confidence_min },
  ];

  const handleCopyCoords = () => {
    if (record.centroid_y == null || record.centroid_x == null) return;
    navigator.clipboard?.writeText(
      `${record.centroid_y.toFixed(6)}, ${record.centroid_x.toFixed(6)}`
    );
    setCopiedCoords(true);
    setTimeout(() => setCopiedCoords(false), 1500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-modal-title"
    >
      <div
        className="absolute inset-0 bg-black/55 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="custom-scrollbar relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border border-[#E5DDD3] bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#183F63] bg-[#0E3150] px-6 py-4 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <ParcelMiniShape
              wkt={record.geometry_wkt}
              verified={Boolean(record.ground_truth)}
              size={46}
              className="border-white/20 bg-white/10"
            />
            <div className="min-w-0">
              <h2 id="record-modal-title" className="text-base font-bold">
                Land Record Details
              </h2>
              <p className="truncate font-mono text-xs text-navy-300">
                {record.polygon_id} • Bhoomi: {record.bho_id || "-"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="cursor-pointer rounded-lg p-2 text-navy-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-500">
              Ground Truth Status
            </span>
            {record.ground_truth ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
                <CheckCircle className="h-3.5 w-3.5" />
                {t("verified")}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                {t("pending")}
              </span>
            )}
          </div>

          <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-600">
              <User className="h-4 w-4 text-navy-600" />
              Owner & Registry Information
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-xs text-gray-500">Owner Name</p>
                <p className="font-semibold text-gray-900">
                  {record.owner_name || t("unassigned")}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Crop / Classification</p>
                <p className="font-medium capitalize text-gray-900">
                  {record.crop_type || record.field_label || "Field"}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-600">
              <Landmark className="h-4 w-4 text-navy-600" />
              Geospatial Boundary Area
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-xl bg-navy-50/70 p-2.5">
                <p className="text-xs font-bold tabular-nums text-navy-900">
                  {areaHa > 0 ? areaHa.toFixed(3) : "-"}
                </p>
                <p className="text-[10px] text-navy-600">Hectares</p>
              </div>
              <div className="rounded-xl bg-navy-50/70 p-2.5">
                <p className="text-xs font-bold tabular-nums text-navy-900">
                  {areaBigha > 0 ? areaBigha.toFixed(2) : "-"}
                </p>
                <p className="text-[10px] text-navy-600">Bigha</p>
              </div>
              <div className="rounded-xl bg-navy-50/70 p-2.5">
                <p className="text-xs font-bold tabular-nums text-navy-900">
                  {areaAcres > 0 ? areaAcres.toFixed(2) : "-"}
                </p>
                <p className="text-[10px] text-navy-600">Acres</p>
              </div>
              <div className="rounded-xl bg-navy-50/70 p-2.5">
                <p className="text-xs font-bold tabular-nums text-navy-900">
                  {areaSqM > 0 ? Math.round(areaSqM).toLocaleString() : "-"}
                </p>
                <p className="text-[10px] text-navy-600">Sq. m</p>
              </div>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-gray-200 bg-white p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-600">
              AI Confidence Telemetry
            </p>
            {confBars.map(({ label, val }) => {
              const pct = typeof val === "number" ? Math.round(val * 100) : null;
              return (
                <div key={label} className="flex items-center gap-2 text-xs">
                  <span className="w-14 font-medium text-gray-500">{label}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100">
                    <div
                      className={`h-full rounded-full ${
                        pct && pct >= 60
                          ? "bg-gov-green-500"
                          : pct && pct >= 45
                          ? "bg-amber-400"
                          : "bg-gray-300"
                      }`}
                      style={{ width: `${pct ?? 0}%` }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono font-semibold text-gray-700">
                    {pct !== null ? `${pct}%` : "-"}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-700">
                Centroid GPS Coordinates
              </span>
              <button
                type="button"
                onClick={handleCopyCoords}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-gray-600 hover:bg-gray-100"
              >
                {copiedCoords ? (
                  <>
                    <Check className="h-3 w-3 text-green-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <p className="mt-1 font-mono text-xs text-gray-700">
              Lat: {record.centroid_y?.toFixed(6) ?? "-"} | Lng:{" "}
              {record.centroid_x?.toFixed(6) ?? "-"}
            </p>
            {record.google_maps_url && (
              <a
                href={record.google_maps_url}
                target="_blank"
                rel="noreferrer"
                className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-navy-600 hover:text-navy-800"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open in Google Maps
              </a>
            )}
          </div>

          {record.ground_truth && (
            <div className="rounded-xl border border-green-200 bg-green-50/60 p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-green-700">
                <ShieldCheck className="h-4 w-4" />
                Digital Signature (SHA-256)
              </p>
              <p className="mt-1 break-all font-mono text-[11px] text-gray-600">
                {hash}
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 border-t border-[#E5DDD3] bg-[#FAF7F2] px-6 py-4">
          <button
            type="button"
            onClick={() => onViewMap(record.polygon_id)}
            className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-[#8B4513] px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#723814]"
          >
            <MapPin className="h-4 w-4" />
            {t("viewOnMap")}
          </button>
          <button
            type="button"
            onClick={() => onOpenPassbook(record)}
            className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-[#0E3150] px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#16426B]"
          >
            <FileBadge2 className="h-4 w-4" />
            {t("passbookBtn")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md border border-[#D6CEC2] bg-white px-4 py-2.5 text-xs font-semibold text-stone-700 transition-colors hover:bg-stone-50"
          >
            {t("close")}
          </button>
        </div>
      </div>
    </div>
  );
}

function LandRecordsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useLanguage();

  const initialQuery = searchParams.get("q") || "";
  const initialField =
    (searchParams.get("field") as SearchFieldType | null) || "all";

  const [records, setRecords] = useState<PolygonRecord[]>([]);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchField, setSearchField] = useState<SearchFieldType>(initialField);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState<"all" | "verified" | "pending">(
    "all"
  );
  const [minConfidence, setMinConfidence] = useState<number>(0);
  const [orderBy, setOrderBy] =
    useState<NonNullable<PolygonQueryOptions["orderBy"]>>("polygon_id.asc");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [selectedRecord, setSelectedRecord] = useState<PolygonRecord | null>(
    null
  );
  const [passbookRecord, setPassbookRecord] = useState<PolygonRecord | null>(
    null
  );

  const fetchPage = useCallback(
    async (targetPage: number) => {
      try {
        setLoading(true);
        setError(null);
        const res = await fetchPolygonsPage({
          limit: PAGE_SIZE,
          offset: targetPage * PAGE_SIZE,
          search: searchQuery,
          searchField,
          status: statusFilter,
          minConfidence,
          orderBy,
          includeGeometry: true,
        });
        setRecords(res.data);
        setTotalCount(res.totalCount);
      } catch (err) {
        console.error("Failed to fetch land records:", err);
        setError(
          err instanceof Error ? err.message : "Failed to fetch land records"
        );
      } finally {
        setLoading(false);
      }
    },
    [searchQuery, searchField, statusFilter, minConfidence, orderBy]
  );

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setLoading(true);
        setError(null);
      }
    });

    fetchPolygonsPage({
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
      search: searchQuery,
      searchField,
      status: statusFilter,
      minConfidence,
      orderBy,
      includeGeometry: true,
    })
      .then((res) => {
        if (!active) return;
        setRecords(res.data);
        setTotalCount(res.totalCount);
      })
      .catch((err) => {
        console.error("Failed to fetch land records:", err);
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to fetch land records"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, searchQuery, searchField, statusFilter, minConfidence, orderBy]);

  const totalPages = useMemo(() => {
    if (!totalCount) return 1;
    return Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  }, [totalCount]);

  const pageMetrics = useMemo(() => {
    const verified = records.filter((r) => r.ground_truth === true).length;
    const areaHa = records.reduce((s, r) => s + (r.area_hectares ?? 0), 0);
    const confs = records
      .map((r) => r.confidence_mean)
      .filter((v): v is number => typeof v === "number");
    const avgConf =
      confs.length > 0
        ? (confs.reduce((a, b) => a + b, 0) / confs.length) * 100
        : 0;
    return { verified, areaHa, avgConf };
  }, [records]);

  const hasActiveFilters =
    Boolean(searchQuery) ||
    statusFilter !== "all" ||
    minConfidence > 0 ||
    orderBy !== "polygon_id.asc";

  const resetFilters = () => {
    setPage(0);
    setSearchQuery("");
    setSearchField("all");
    setStatusFilter("all");
    setMinConfidence(0);
    setOrderBy("polygon_id.asc");
  };

  const handleExportCsv = () => {
    const header = [
      "polygon_id",
      "bho_id",
      "owner_name",
      "field_label",
      "crop_type",
      "ground_truth",
      "confidence_mean",
      "area_hectares",
      "centroid_y",
      "centroid_x",
    ];
    const rows = records.map((r) => [
      r.polygon_id,
      r.bho_id || "",
      `"${(r.owner_name || "").replace(/"/g, '""')}"`,
      r.field_label || "",
      r.crop_type || "",
      String(Boolean(r.ground_truth)),
      typeof r.confidence_mean === "number" ? r.confidence_mean.toFixed(4) : "",
      (r.area_hectares ?? computeAreaHectares(r.geometry_wkt)).toFixed(4),
      r.centroid_y ?? "",
      r.centroid_x ?? "",
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bhoomi-records-page-${page + 1}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportGeoJson = () => {
    const geojson = buildGeoJsonCollection(records);
    const blob = new Blob([JSON.stringify(geojson, null, 2)], {
      type: "application/geo+json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bhoomi-parcels-page-${page + 1}.geojson`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div id="main-content" className="min-h-screen bg-[#FAF7F2] text-stone-900">
      {/* Warm Cream Institutional Registry Header matching Home Portal */}
      <div className="border-b border-[#E5DDD3] bg-[#FBF7F2]">
        <div className="mx-auto max-w-[1440px] px-5 py-7 sm:px-8 lg:px-12">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-[#DFD5C7] bg-white px-3 py-1 text-[11px] font-semibold text-[#723814]">
                <Database className="h-3.5 w-3.5 text-[#8B4513]" strokeWidth={1.75} />
                {t("khatauniBadge")}
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[#1A1A1A] sm:text-3xl">
                {t("recordsTitle")}
              </h1>
              <p className="mt-1 text-sm text-[#723814]">{t("recordsSubtitle")}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fetchPage(page)}
                className="flex cursor-pointer items-center gap-1.5 rounded-md border border-[#D6CEC2] bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 transition-colors hover:bg-[#FAF6F0]"
              >
                <RefreshCw className={`h-4 w-4 text-[#8B4513] ${loading ? "animate-spin" : ""}`} />
                {t("refresh")}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={records.length === 0}
                className="flex cursor-pointer items-center gap-1.5 rounded-md border border-[#D6CEC2] bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 transition-colors hover:bg-[#FAF6F0] disabled:opacity-50"
              >
                <Download className="h-4 w-4 text-[#8B4513]" />
                {t("exportCsv")}
              </button>
              <button
                type="button"
                onClick={handleExportGeoJson}
                disabled={records.length === 0}
                className="flex cursor-pointer items-center gap-1.5 rounded-md bg-[#8B4513] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#723814] disabled:opacity-50"
              >
                <FileJson className="h-4 w-4" />
                {t("exportGeoJson")}
              </button>
            </div>
          </div>

          {/* Warm Bordered Summary Metrics */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-md border border-[#E5DDD3] bg-white px-4 py-3">
              <p className="text-[11px] font-medium text-stone-500">{t("metricMatching")}</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#1A1A1A]">
                {(totalCount ?? records.length).toLocaleString()}
              </p>
            </div>
            <div className="rounded-md border border-[#E5DDD3] bg-white px-4 py-3">
              <p className="text-[11px] font-medium text-stone-500">{t("metricVerifiedPage")}</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#15803D]">
                {pageMetrics.verified} / {records.length}
              </p>
            </div>
            <div className="rounded-md border border-[#E5DDD3] bg-white px-4 py-3">
              <p className="text-[11px] font-medium text-stone-500">{t("metricPageArea")}</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#1A1A1A]">
                {pageMetrics.areaHa.toFixed(1)} ha
              </p>
            </div>
            <div className="rounded-md border border-[#E5DDD3] bg-white px-4 py-3">
              <p className="text-[11px] font-medium text-stone-500">{t("metricMeanConf")}</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-lg font-bold tabular-nums text-[#8B4513]">
                <Gauge className="h-4 w-4" strokeWidth={1.75} />
                {pageMetrics.avgConf.toFixed(1)}%
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-5 py-6 sm:px-8 lg:px-12">
        {/* Search & Controls */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <SearchBar
            initialQuery={searchQuery}
            initialType={searchField}
            placeholder={t("searchPlaceholder")}
            searchLabel={t("searchBtn")}
            onSearch={(type, q) => {
              setPage(0);
              setSearchField(type);
              setSearchQuery(q);
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex items-center">
              <ArrowDownUp className="pointer-events-none absolute ml-2.5 h-3.5 w-3.5 text-[#8B4513]" />
              <select
                value={orderBy}
                onChange={(e) => {
                  setPage(0);
                  setOrderBy(
                    e.target.value as NonNullable<PolygonQueryOptions["orderBy"]>
                  );
                }}
                aria-label="Sort records"
                className="rounded-md border border-[#D6CEC2] bg-white py-2.5 pl-8 pr-3 text-xs sm:text-sm font-medium text-stone-700 outline-none focus:border-[#8B4513]"
              >
                <option value="polygon_id.asc">{t("sortPolyId")}</option>
                <option value="confidence_mean.desc">{t("sortConfDesc")}</option>
                <option value="confidence_mean.asc">{t("sortConfAsc")}</option>
              </select>
            </div>

            <div className="flex rounded-md border border-[#D6CEC2] bg-white p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                aria-label="Table view"
                className={`cursor-pointer rounded p-2 transition-colors ${
                  viewMode === "table"
                    ? "bg-[#8B4513] text-white"
                    : "text-stone-500 hover:bg-[#FAF6F0]"
                }`}
              >
                <TableProperties className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="Grid view"
                className={`cursor-pointer rounded p-2 transition-colors ${
                  viewMode === "grid"
                    ? "bg-[#8B4513] text-white"
                    : "text-stone-500 hover:bg-[#FAF6F0]"
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Clean Icon Filter Chips (zero emojis) */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          {[
            {
              label: t("tabAll"),
              icon: Database,
              active: statusFilter === "all" && minConfidence === 0,
              onClick: () => {
                setPage(0);
                setStatusFilter("all");
                setMinConfidence(0);
              },
            },
            {
              label: t("tabVerified"),
              icon: CheckCircle2,
              active: statusFilter === "verified",
              onClick: () => {
                setPage(0);
                setStatusFilter("verified");
              },
            },
            {
              label: t("chipPending"),
              icon: Clock,
              active: statusFilter === "pending",
              onClick: () => {
                setPage(0);
                setStatusFilter("pending");
              },
            },
            {
              label: t("chipHighConf"),
              icon: Gauge,
              active: minConfidence === 55,
              onClick: () => {
                setPage(0);
                setMinConfidence((prev) => (prev === 55 ? 0 : 55));
              },
            },
          ].map((chip) => {
            const ChipIcon = chip.icon;
            return (
              <button
                key={chip.label}
                type="button"
                onClick={chip.onClick}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  chip.active
                    ? "border-[#8B4513] bg-[#8B4513] text-white"
                    : "border-[#DFD5C7] bg-white text-stone-700 hover:border-[#8B4513] hover:bg-[#FAF6F0]"
                }`}
              >
                <ChipIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
                {chip.label}
              </button>
            );
          })}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              <RotateCcw className="h-3 w-3" />
              {t("resetBtn")}
            </button>
          )}
        </div>

        {error && (
          <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <strong>Error:</strong> {error}
          </div>
        )}

        {!loading && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-gray-500">
            <p>
              {t("showingRecords")}{" "}
              <span className="font-semibold text-gray-900">
                {records.length === 0 ? 0 : page * PAGE_SIZE + 1}–
                {page * PAGE_SIZE + records.length}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-gray-900">
                {(totalCount ?? records.length).toLocaleString()}
              </span>{" "}
              {t("matchingWord")} {t("recordPlural")}
            </p>
            <p className="text-xs text-gray-400">
              {t("pageWord")} {page + 1} {t("ofWord")} {totalPages}
            </p>
          </div>
        )}

        <div className="mt-4">
          {loading ? (
            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
              <table className="w-full">
                <tbody>
                  {Array.from({ length: 6 }).map((_, r) => (
                    <tr key={r} className="border-b border-gray-50">
                      {Array.from({ length: 6 }).map((__, c) => (
                        <td key={c} className="px-4 py-4">
                          <div
                            className="skeleton-pulse h-4 rounded bg-gray-200"
                            style={{ width: `${55 + ((r * 7 + c * 11) % 35)}%` }}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : records.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-200 bg-white px-8 py-16 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-navy-50">
                <FileSearch className="h-8 w-8 text-navy-400" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-gray-900">
                {t("noRecordsTitle")}
              </h3>
              <p className="mt-1 max-w-sm text-sm text-gray-500">
                {t("noRecordsDesc")}
              </p>
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {records.map((rec) => {
                const areaHa = rec.area_hectares ?? 0;
                const bigha = rec.area_sq_m ? (rec.area_sq_m / 2529.29).toFixed(2) : null;
                const confPct =
                  typeof rec.confidence_mean === "number"
                    ? Math.round(rec.confidence_mean * 100)
                    : null;
                return (
                  <div
                    key={rec.polygon_id}
                    className={`flex flex-col justify-between overflow-hidden rounded-md border border-[#E5DDD3] border-t-4 ${
                      rec.ground_truth ? "border-t-[#15803D]" : "border-t-[#8B4513]"
                    } bg-white p-5 shadow-xs transition-colors hover:border-[#8B4513]`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <ParcelMiniShape
                            wkt={rec.geometry_wkt}
                            verified={Boolean(rec.ground_truth)}
                            size={44}
                          />
                          <div className="min-w-0">
                            <p className="truncate font-mono text-sm font-bold text-gray-900">
                              {rec.polygon_id}
                            </p>
                            <p className="font-mono text-[11px] text-gray-400">
                              {rec.bho_id || "-"}
                            </p>
                          </div>
                        </div>
                        {rec.ground_truth ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-[11px] font-semibold text-green-700">
                            <CheckCircle className="h-3 w-3" />
                            {t("verified")}
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center rounded-full border border-gray-200 bg-gray-50 px-2.5 py-0.5 text-[11px] font-semibold text-gray-500">
                            {t("pending")}
                          </span>
                        )}
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded border border-[#EFE8DF] bg-[#FAF7F2] p-2.5">
                          <span className="text-stone-500">{t("colOwner")}</span>
                          <p className="mt-0.5 truncate font-semibold text-stone-800">
                            {rec.owner_name || t("unassigned")}
                          </p>
                        </div>
                        <div className="rounded border border-[#EFE8DF] bg-[#FAF7F2] p-2.5">
                          <span className="text-stone-500">{t("colArea")}</span>
                          <p className="mt-0.5 font-semibold tabular-nums text-stone-800">
                            {areaHa > 0 ? `${areaHa.toFixed(2)} ha` : "N/A"}
                            {bigha ? ` (${bigha} b)` : ""}
                          </p>
                        </div>
                        <div className="rounded border border-[#EFE8DF] bg-[#FAF7F2] p-2.5">
                          <span className="text-stone-500">{t("colCrop")}</span>
                          <p className="mt-0.5 font-semibold capitalize text-stone-800">
                            {rec.crop_type || t("unassignedCrop")}
                          </p>
                        </div>
                        <div className="rounded border border-[#EFE8DF] bg-[#FAF7F2] p-2.5">
                          <span className="text-stone-500">{t("colConfidence")}</span>
                          <p className="mt-0.5 font-semibold tabular-nums text-stone-800">
                            {confPct !== null ? `${confPct}%` : "-"}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-1.5 border-t border-[#EFE8DF] pt-3">
                      <button
                        type="button"
                        onClick={() => setSelectedRecord(rec)}
                        className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded border border-[#D6CEC2] bg-white px-2.5 py-2 text-xs font-semibold text-stone-700 hover:bg-[#FAF6F0]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {t("detailsBtn")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPassbookRecord(rec)}
                        className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded border border-[#D6CEC2] bg-[#FAF6F0] px-2.5 py-2 text-xs font-semibold text-[#723814] hover:bg-[#F3EAE0]"
                      >
                        <FileBadge2 className="h-3.5 w-3.5" />
                        {t("passbookShort")}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          router.push(
                            `/map-view?parcel=${encodeURIComponent(rec.polygon_id)}`
                          )
                        }
                        className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded bg-[#8B4513] px-2.5 py-2 text-xs font-semibold text-white hover:bg-[#723814]"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        {t("mapShort")}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-hidden rounded-md border border-[#E5DDD3] bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-[#E5DDD3] bg-[#FAF7F2]">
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
                    {records.map((rec) => {
                      const areaHa =
                        rec.area_hectares ??
                        computeAreaHectares(rec.geometry_wkt);
                      const bigha = rec.area_sq_m
                        ? (rec.area_sq_m / 2529.29).toFixed(2)
                        : null;
                      const confPct =
                        typeof rec.confidence_mean === "number"
                          ? Math.round(rec.confidence_mean * 100)
                          : null;
                      return (
                        <tr
                          key={rec.polygon_id}
                          className="transition-colors hover:bg-navy-50/40"
                        >
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-3">
                              <ParcelMiniShape
                                wkt={rec.geometry_wkt}
                                verified={Boolean(rec.ground_truth)}
                                size={36}
                              />
                              <div>
                                <p className="font-mono text-sm font-semibold text-gray-900">
                                  {rec.polygon_id}
                                </p>
                                <p className="font-mono text-xs text-gray-500">
                                  {rec.bho_id || "-"}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="text-sm font-medium text-gray-900">
                              {rec.owner_name || t("unassigned")}
                            </p>
                            <p className="text-xs capitalize text-gray-500">
                              {rec.field_label || "field"}
                            </p>
                          </td>
                          <td className="hidden md:table-cell px-4 py-3.5">
                            <span className="inline-flex items-center gap-1.5 text-sm capitalize text-gray-800">
                              <Wheat className="h-3.5 w-3.5 text-amber-500" />
                              {rec.crop_type || "Unassigned"}
                            </span>
                          </td>
                          <td className="hidden lg:table-cell px-4 py-3.5 tabular-nums">
                            {areaHa > 0 ? (
                              <div>
                                <p className="text-sm font-medium text-gray-800">
                                  {areaHa.toFixed(2)} ha
                                </p>
                                {bigha && (
                                  <p className="text-[11px] text-gray-400">
                                    {bigha} bigha
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-gray-400">N/A</span>
                            )}
                          </td>
                          <td className="hidden sm:table-cell px-4 py-3.5">
                            {confPct !== null ? (
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-14 overflow-hidden rounded-full bg-gray-200">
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
                              <span className="text-xs text-gray-400">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            {rec.ground_truth ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-green-700">
                                <CheckCircle className="h-3 w-3" />
                                {t("verified")}
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full border border-gray-200 bg-gray-50 px-2.5 py-0.5 text-xs font-semibold text-gray-600">
                                {t("pending")}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setSelectedRecord(rec)}
                                title={t("viewDetails")}
                                aria-label={`View details for ${rec.polygon_id}`}
                                className="cursor-pointer rounded-lg p-2 text-gray-400 transition-colors hover:bg-navy-50 hover:text-navy-700"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPassbookRecord(rec)}
                                title={t("passbookBtn")}
                                aria-label={`Open Digital Passbook for ${rec.polygon_id}`}
                                className="cursor-pointer rounded-lg p-2 text-gray-400 transition-colors hover:bg-gov-green-50 hover:text-gov-green-700"
                              >
                                <FileBadge2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  router.push(
                                    `/map-view?parcel=${encodeURIComponent(
                                      rec.polygon_id
                                    )}`
                                  )
                                }
                                title={t("viewOnMap")}
                                aria-label={`View ${rec.polygon_id} on map`}
                                className="cursor-pointer rounded-lg p-2 text-gray-400 transition-colors hover:bg-navy-50 hover:text-navy-700"
                              >
                                <MapPin className="h-4 w-4" />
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
          )}

          {/* Pagination Controls */}
          {!loading && totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between rounded-md border border-[#E5DDD3] bg-white px-4 py-3 shadow-xs">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="flex cursor-pointer items-center gap-1 rounded border border-[#D6CEC2] px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-[#FAF6F0] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                {t("prevBtn")}
              </button>
              <span className="text-xs font-semibold text-stone-600">
                {t("pageWord")} {page + 1} {t("ofWord")} {totalPages}
              </span>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="flex cursor-pointer items-center gap-1 rounded border border-[#D6CEC2] px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-[#FAF6F0] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {t("nextBtn")}
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {selectedRecord && (
        <RecordDetailModal
          record={selectedRecord}
          onClose={() => setSelectedRecord(null)}
          onViewMap={(id) => {
            setSelectedRecord(null);
            router.push(`/map-view?parcel=${encodeURIComponent(id)}`);
          }}
          onOpenPassbook={(rec) => {
            setSelectedRecord(null);
            setPassbookRecord(rec);
          }}
        />
      )}

      {passbookRecord && (
        <DigitalPassbookModal
          polygon={passbookRecord}
          onClose={() => setPassbookRecord(null)}
        />
      )}
    </div>
  );
}

export default function LandRecordsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-navy-200 border-t-navy-600" />
        </div>
      }
    >
      <LandRecordsContent />
    </Suspense>
  );
}
