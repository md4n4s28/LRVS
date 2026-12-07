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

    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,wind_speed_10m&hourly=soil_moisture_3_to_9cm&timezone=auto`
    )
      .then((res) => res.json())
      .then((wx) => {
        if (!active) return;
        const temp = wx.current?.temperature_2m;
        const wind = wx.current?.wind_speed_10m;
        const soil = wx.hourly?.soil_moisture_3_to_9cm?.[0];
        let cropHint = "Suitable for Wheat";
        if (typeof temp === "number" && temp > 30) cropHint = "Suitable for Cotton";
        if (typeof soil === "number" && soil > 0.3) cropHint = "Suitable for Rice";
        setWeather({
          loading: false,
          error: false,
          temp: temp ?? "—",
          wind: wind ?? "—",
          soil: soil ?? "N/A",
          cropHint,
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
      <div className="absolute right-4 top-20 bottom-12 z-20 flex w-[calc(100vw-2rem)] max-w-[365px] flex-col overflow-hidden rounded-2xl border border-gray-200/90 bg-white/95 shadow-2xl backdrop-blur-md">
        {/* Header with mini boundary silhouette */}
        <div className="flex items-start justify-between gap-2 border-b border-gray-100 bg-navy-900 px-4 py-3.5 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <ParcelMiniShape
              wkt={polygon.geometry_wkt}
              verified={Boolean(polygon.ground_truth)}
              size={44}
              className="border-white/20 bg-white/10"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate font-mono text-sm font-bold">
                  {polygon.polygon_id}
                </span>
                {polygon.ground_truth ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gov-green-500/20 px-2 py-0.5 text-[10px] font-bold text-gov-green-400 ring-1 ring-gov-green-400/30">
                    <CheckCircle className="h-3 w-3" />
                    {t("verified")}
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 ring-1 ring-amber-400/30">
                    {t("pending")}
                  </span>
                )}
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-navy-300">
                Bhoomi ID: {polygon.bho_id || "—"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="cursor-pointer rounded-lg p-1 text-navy-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="custom-scrollbar flex-1 space-y-3.5 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
              <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                <User className="h-3 w-3" />
                {t("inspectorOwner")}
              </p>
              <p className="mt-1 truncate text-xs font-bold text-gray-900">
                {polygon.owner_name || t("unassigned")}
              </p>
            </div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
              <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                <Wheat className="h-3 w-3 text-amber-500" />
                {t("inspectorCrop")}
              </p>
              <p className="mt-1 truncate text-xs font-bold capitalize text-gray-900">
                {polygon.crop_type || polygon.field_label || "Unassigned"}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
              {t("inspectorAreaTitle")}
            </p>
            <div className="mt-2 grid grid-cols-4 gap-1.5 text-center">
              <div className="rounded-lg bg-navy-50/70 p-2">
                <p className="text-xs font-bold tabular-nums text-navy-900">
                  {areaHa > 0 ? areaHa.toFixed(2) : "—"}
                </p>
                <p className="text-[9px] text-navy-600">Hectare</p>
              </div>
              <div className="rounded-lg bg-navy-50/70 p-2">
                <p className="text-xs font-bold tabular-nums text-navy-900">
                  {areaBigha > 0 ? areaBigha.toFixed(2) : "—"}
                </p>
                <p className="text-[9px] text-navy-600">Bigha</p>
              </div>
              <div className="rounded-lg bg-navy-50/70 p-2">
                <p className="text-xs font-bold tabular-nums text-navy-900">
                  {areaAcres > 0 ? areaAcres.toFixed(2) : "—"}
                </p>
                <p className="text-[9px] text-navy-600">Acres</p>
              </div>
              <div className="rounded-lg bg-navy-50/70 p-2">
                <p className="text-xs font-bold tabular-nums text-navy-900">
                  {areaSqM > 0 ? Math.round(areaSqM).toLocaleString() : "—"}
                </p>
                <p className="text-[9px] text-navy-600">Sq. m</p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-3">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-400">
              {t("inspectorConfidenceTitle")}
            </p>
            <div className="space-y-2">
              {confBars.map(({ label, val }) => {
                const pct = typeof val === "number" ? Math.round(val * 100) : null;
                return (
                  <div key={label} className="flex items-center gap-2 text-xs">
                    <span className="w-12 text-[11px] font-medium text-gray-500">
                      {label}
                    </span>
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
                    <span className="w-9 text-right font-mono text-[11px] font-semibold text-gray-700">
                      {pct !== null ? `${pct}%` : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-[11px] font-bold text-gray-700">
                <MapPin className="h-3.5 w-3.5 text-navy-600" />
                {t("inspectorGpsTitle")}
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
            <p className="mt-1.5 font-mono text-[11px] text-gray-600">
              {lat != null ? lat.toFixed(6) : "—"},{" "}
              {lng != null ? lng.toFixed(6) : "—"}
            </p>
            {polygon.google_maps_url && (
              <a
                href={polygon.google_maps_url}
                target="_blank"
                rel="noreferrer"
                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-navy-600 hover:text-navy-800"
              >
                <ExternalLink className="h-3 w-3" />
                Open in Google Maps
              </a>
            )}
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-3">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-400">
              {t("inspectorWeatherTitle")}
            </p>
            {weather.loading ? (
              <p className="text-xs text-gray-400">Fetching live telemetry...</p>
            ) : weather.error ? (
              <p className="text-xs text-red-500">Weather telemetry unavailable</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 text-xs text-gray-700">
                <div className="flex items-center gap-1.5 rounded-lg bg-gray-50 p-2">
                  <Thermometer className="h-3.5 w-3.5 text-orange-500" />
                  <span>{weather.temp}°C</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-gray-50 p-2">
                  <Wind className="h-3.5 w-3.5 text-sky-500" />
                  <span>{weather.wind} km/h</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-gray-50 p-2">
                  <Droplets className="h-3.5 w-3.5 text-blue-500" />
                  <span>Soil: {weather.soil}</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-gov-green-50 p-2 font-medium text-gov-green-700">
                  <Wheat className="h-3.5 w-3.5" />
                  <span className="truncate">{weather.cropHint}</span>
                </div>
              </div>
            )}
          </div>

          {polygon.ground_truth && (
            <div className="rounded-xl border border-green-200 bg-green-50/70 p-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-[11px] font-bold text-green-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {t("inspectorCertTitle")}
                </span>
                <button
                  type="button"
                  onClick={handleCopyHash}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-green-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-green-700 hover:bg-green-100"
                >
                  {copiedHash ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="mt-1 break-all font-mono text-[10px] text-gray-600">
                {signature}
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="space-y-2 border-t border-gray-100 bg-gray-50 p-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onRunAiScan(polygon)}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-navy-700 px-3 py-2.5 text-[11px] font-bold text-white shadow-sm transition-colors hover:bg-navy-800"
            >
              <Satellite className="h-3.5 w-3.5 text-gov-green-400" />
              {t("inspectorAiScan")}
            </button>
            <button
              type="button"
              onClick={() => setPassbookOpen(true)}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gov-green-600 px-3 py-2.5 text-[11px] font-bold text-white shadow-sm transition-colors hover:bg-gov-green-700"
            >
              <FileBadge2 className="h-3.5 w-3.5" />
              {t("passbookBtn")}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onStartDisputeWith(polygon)}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-[11px] font-semibold text-gray-700 hover:bg-gray-100"
            >
              <Scale className="h-3.5 w-3.5 text-red-500" />
              {t("inspectorCheckOverlap")}
            </button>
            <button
              type="button"
              onClick={handleDownloadParcelJson}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-[11px] font-semibold text-gray-700 hover:bg-gray-100"
            >
              <Download className="h-3.5 w-3.5 text-navy-600" />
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
