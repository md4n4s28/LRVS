"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle,
  Copy,
  Download,
  Droplets,
  ExternalLink,
  FileBadge2,
  MapPin,
  Satellite,
  Scale,
  ShieldCheck,
  Thermometer,
  User,
  Wheat,
  Wind,
  X,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import ParcelMiniShape from "@/components/ParcelMiniShape";
import DigitalPassbookModal from "@/components/map/DigitalPassbookModal";
import { computeAreaHectares, computeAreaSqMeters, sha256Hex } from "@/lib/wkt";
import type { PolygonRecord } from "@/types/polygon";

interface WeatherState {
  loading: boolean;
  error: boolean;
  temp?: number | string;
  wind?: number | string;
  soil?: number | string;
  cropHint?: string;
}

export default function ParcelInspectorDrawer({
  polygon,
  onClose,
  onRunAiScan,
  onStartDisputeWith,
}: {
  polygon: PolygonRecord;
  onClose: () => void;
  onRunAiScan: (poly: PolygonRecord) => void;
  onStartDisputeWith: (poly: PolygonRecord) => void;
}) {
  const { t } = useLanguage();
  const [signature, setSignature] = useState<string>("Computing...");
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);
  const [passbookOpen, setPassbookOpen] = useState(false);
  const [weather, setWeather] = useState<WeatherState>({ loading: true, error: false });

  const lat = polygon.centroid_y;
  const lng = polygon.centroid_x;
  const areaSqM = polygon.area_sq_m ?? computeAreaSqMeters(polygon.geometry_wkt);
  const areaHa = polygon.area_hectares ?? computeAreaHectares(polygon.geometry_wkt);
  const areaAcres = areaHa * 2.47105;
  const areaBigha = areaSqM / 2529.29;

  useEffect(() => {
    let active = true;
    if (polygon.ground_truth) {
      const payload = `${polygon.polygon_id}-${polygon.owner_name || "Not Assigned"}-${
        lng ?? 0
      }-${lat ?? 0}-VERIFIED`;
      sha256Hex(payload).then((hex) => {
        if (active) setSignature(hex);
      });
    }
    return () => {
      active = false;
    };
  }, [polygon, lat, lng]);

  useEffect(() => {
    let active = true;
    if (typeof lat !== "number" || typeof lng !== "number") {
      queueMicrotask(() => {
        if (active) setWeather({ loading: false, error: true });
      });
      return;
    }

    queueMicrotask(() => {
      if (active) setWeather({ loading: true, error: false });
    });

    fetch(`/api/weather?lat=${lat}&longitude=${lng}&lng=${lng}`)
      .then((res) => {
        if (!res.ok) throw new Error("Weather unavailable");
        return res.json();
      })
      .then((wx) => {
        if (!active) return;
        setWeather({
          loading: false,
          error: false,
          temp: wx.temp ?? "-",
          wind: wx.wind ?? "-",
          soil: wx.soil ?? "N/A",
          cropHint: wx.cropHint ?? "Suitable for Wheat",
        });
      })
      .catch(() => {
        if (active) setWeather({ loading: false, error: true });
      });

    return () => {
      active = false;
    };
  }, [lat, lng]);

  const handleCopyCoords = () => {
    if (lat == null || lng == null) return;
    navigator.clipboard?.writeText(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
    setCopiedCoords(true);
    setTimeout(() => setCopiedCoords(false), 1500);
  };

  const handleCopyHash = () => {
    navigator.clipboard?.writeText(signature);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 1500);
  };

  const handleDownloadParcelJson = () => {
    const blob = new Blob([JSON.stringify(polygon, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${polygon.polygon_id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const confBars = [
    { label: "Mean", val: polygon.confidence_mean },
    { label: "Median", val: polygon.confidence_median },
    { label: "Min", val: polygon.confidence_min },
  ];

  return (
    <>
      <div className="absolute right-4 top-20 bottom-12 z-20 flex w-[calc(100vw-2rem)] max-w-[365px] flex-col overflow-hidden rounded-2xl border border-[#DFD5C7] bg-[#FFFDF9]/96 shadow-2xl backdrop-blur-md">
        {/* Header harmonized with Website Navy/Brown Theme */}
        <div className="flex items-start justify-between gap-2 border-b border-[#E5DDD3] bg-gradient-to-r from-[#0E3150] to-[#17466E] px-4 py-3.5 text-white">
          <div className="flex min-w-0 items-center gap-3">
            <ParcelMiniShape
              wkt={polygon.geometry_wkt}
              verified={Boolean(polygon.ground_truth)}
              size={44}
              className="border-white/25 bg-white/12"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate font-mono text-sm font-bold">
                  {polygon.polygon_id}
                </span>
                {polygon.ground_truth ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/18 px-2 py-0.5 text-[10px] font-bold text-amber-200 ring-1 ring-white/30">
                    <CheckCircle className="h-3 w-3" />
                    {t("verified")}
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 rounded-full bg-[#8B4513]/85 px-2 py-0.5 text-[10px] font-bold text-amber-100 ring-1 ring-amber-300/35">
                    {t("pending")}
                  </span>
                )}
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-slate-200">
                Bhoomi ID: {polygon.bho_id || "-"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="cursor-pointer rounded-lg p-1 text-slate-200 transition-colors hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body in Warm Cream & Terracotta Palette */}
        <div className="custom-scrollbar flex-1 space-y-3.5 overflow-y-auto bg-[#FAF7F2]/75 p-4">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[#E5DDD3] bg-white p-3">
              <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#723814]">
                <User className="h-3 w-3 text-[#8B4513]" />
                {t("inspectorOwner")}
              </p>
              <p className="mt-1 truncate text-xs font-bold text-[#1A1A1A]">
                {polygon.owner_name || t("unassigned")}
              </p>
            </div>
            <div className="rounded-xl border border-[#E5DDD3] bg-white p-3">
              <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#723814]">
                <Wheat className="h-3 w-3 text-[#8B4513]" />
                {t("inspectorCrop")}
              </p>
              <p className="mt-1 truncate text-xs font-bold capitalize text-[#1A1A1A]">
                {polygon.crop_type || polygon.field_label || "Unassigned"}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#E5DDD3] bg-white p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#723814]">
              {t("inspectorAreaTitle")}
            </p>
            <div className="mt-2 grid grid-cols-4 gap-1.5 text-center">
              <div className="rounded-lg border border-[#EFE8DF] bg-[#FAF6F0] p-2">
                <p className="text-xs font-bold tabular-nums text-[#0E3150]">
                  {areaHa > 0 ? areaHa.toFixed(2) : "-"}
                </p>
                <p className="text-[9px] font-medium text-[#723814]">Hectare</p>
              </div>
              <div className="rounded-lg border border-[#EFE8DF] bg-[#FAF6F0] p-2">
                <p className="text-xs font-bold tabular-nums text-[#0E3150]">
                  {areaBigha > 0 ? areaBigha.toFixed(2) : "-"}
                </p>
                <p className="text-[9px] font-medium text-[#723814]">Bigha</p>
              </div>
              <div className="rounded-lg border border-[#EFE8DF] bg-[#FAF6F0] p-2">
                <p className="text-xs font-bold tabular-nums text-[#0E3150]">
                  {areaAcres > 0 ? areaAcres.toFixed(2) : "-"}
                </p>
                <p className="text-[9px] font-medium text-[#723814]">Acres</p>
              </div>
              <div className="rounded-lg border border-[#EFE8DF] bg-[#FAF6F0] p-2">
                <p className="text-xs font-bold tabular-nums text-[#0E3150]">
                  {areaSqM > 0 ? Math.round(areaSqM).toLocaleString() : "-"}
                </p>
                <p className="text-[9px] font-medium text-[#723814]">Sq. m</p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#E5DDD3] bg-white p-3">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[#723814]">
              {t("inspectorConfidenceTitle")}
            </p>
            <div className="space-y-2">
              {confBars.map(({ label, val }) => {
                const pct = typeof val === "number" ? Math.round(val * 100) : null;
                return (
                  <div key={label} className="flex items-center gap-2 text-xs">
                    <span className="w-12 text-[11px] font-medium text-stone-600">
                      {label}
                    </span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EDE3D6]">
                      <div
                        className={`h-full rounded-full ${
                          pct && pct >= 60
                            ? "bg-[#0E3150]"
                            : pct && pct >= 45
                              ? "bg-[#8B4513]"
                              : "bg-[#C7A687]"
                        }`}
                        style={{ width: `${pct ?? 0}%` }}
                      />
                    </div>
                    <span className="w-9 text-right font-mono text-[11px] font-semibold text-[#1A1A1A]">
                      {pct !== null ? `${pct}%` : "-"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-[#E5DDD3] bg-[#FAF6F0] p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-[11px] font-bold text-[#723814]">
                <MapPin className="h-3.5 w-3.5 text-[#8B4513]" />
                {t("inspectorGpsTitle")}
              </span>
              <button
                type="button"
                onClick={handleCopyCoords}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#DFD5C7] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#723814] hover:bg-[#F5EDE3]"
              >
                {copiedCoords ? (
                  <>
                    <Check className="h-3 w-3 text-[#8B4513]" />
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
            <p className="mt-1.5 font-mono text-[11px] text-stone-700">
              {lat != null ? lat.toFixed(6) : "-"},{" "}
              {lng != null ? lng.toFixed(6) : "-"}
            </p>
            {polygon.google_maps_url && (
              <a
                href={polygon.google_maps_url}
                target="_blank"
                rel="noreferrer"
                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0E3150] hover:text-[#8B4513]"
              >
                <ExternalLink className="h-3 w-3" />
                Open in Google Maps
              </a>
            )}
          </div>

          <div className="rounded-xl border border-[#E5DDD3] bg-white p-3">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[#723814]">
              {t("inspectorWeatherTitle")}
            </p>
            {weather.loading ? (
              <p className="text-xs text-stone-400">Fetching live telemetry...</p>
            ) : weather.error ? (
              <p className="text-xs text-red-600">Weather telemetry unavailable</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 text-xs text-stone-800">
                <div className="flex items-center gap-1.5 rounded-lg border border-[#EFE8DF] bg-[#FAF6F0] p-2">
                  <Thermometer className="h-3.5 w-3.5 text-[#8B4513]" />
                  <span>{weather.temp}°C</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg border border-[#EFE8DF] bg-[#FAF6F0] p-2">
                  <Wind className="h-3.5 w-3.5 text-[#0E3150]" />
                  <span>{weather.wind} km/h</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg border border-[#EFE8DF] bg-[#FAF6F0] p-2">
                  <Droplets className="h-3.5 w-3.5 text-[#0E3150]" />
                  <span>Soil: {weather.soil}</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg border border-[#DFD5C7] bg-[#F5EDE3] p-2 font-semibold text-[#723814]">
                  <Wheat className="h-3.5 w-3.5 text-[#8B4513]" />
                  <span className="truncate">{weather.cropHint}</span>
                </div>
              </div>
            )}
          </div>

          {polygon.ground_truth && (
            <div className="rounded-xl border border-[#C9D8E6] bg-[#EEF4F9] p-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-[11px] font-bold text-[#0E3150]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#8B4513]" />
                  {t("inspectorCertTitle")}
                </span>
                <button
                  type="button"
                  onClick={handleCopyHash}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#C9D8E6] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0E3150] hover:bg-[#FAF6F0]"
                >
                  {copiedHash ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="mt-1 break-all font-mono text-[10px] text-stone-700">
                {signature}
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="space-y-2 border-t border-[#E5DDD3] bg-[#FAF6F0] p-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onRunAiScan(polygon)}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#0E3150] px-3 py-2.5 text-[11px] font-semibold text-white shadow-xs transition-colors hover:bg-[#16426B]"
            >
              <Satellite className="h-3.5 w-3.5 text-amber-300" />
              {t("inspectorAiScan")}
            </button>
            <button
              type="button"
              onClick={() => setPassbookOpen(true)}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#8B4513] px-3 py-2.5 text-[11px] font-semibold text-white shadow-xs transition-colors hover:bg-[#723814]"
            >
              <FileBadge2 className="h-3.5 w-3.5" />
              {t("passbookBtn")}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onStartDisputeWith(polygon)}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#D6CEC2] bg-white px-3 py-2 text-[11px] font-semibold text-stone-700 hover:bg-[#F3EAE0]"
            >
              <Scale className="h-3.5 w-3.5 text-red-600" />
              {t("inspectorCheckOverlap")}
            </button>
            <button
              type="button"
              onClick={handleDownloadParcelJson}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#D6CEC2] bg-white px-3 py-2 text-[11px] font-semibold text-stone-700 hover:bg-[#F3EAE0]"
            >
              <Download className="h-3.5 w-3.5 text-[#8B4513]" />
              Export JSON
            </button>
          </div>
        </div>
      </div>

      {passbookOpen && (
        <DigitalPassbookModal
          polygon={polygon}
          onClose={() => setPassbookOpen(false)}
        />
      )}
    </>
  );
}
