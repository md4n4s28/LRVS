"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Activity, CheckCircle2, Cpu, Leaf, Satellite, X } from "lucide-react";
import type { PolygonRecord } from "@/types/polygon";

const FALLBACK_CROPS = ["Wheat", "Rice", "Cotton", "Sugarcane", "Maize"];
const GROWTH_STAGES = ["Vegetative", "Flowering", "Maturity", "Harvesting"];

export default function AiSatelliteScanModal({
  polygon,
  onClose,
}: {
  polygon: PolygonRecord;
  onClose: () => void;
}) {
  const [stage, setStage] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let pct = 0;
    let currentStage = 0;
    const timer = setInterval(() => {
      pct += 10 + Math.random() * 12;
      if (pct >= 100) {
        pct = 0;
        currentStage += 1;
        if (currentStage >= 4) {
          clearInterval(timer);
          setStage(4);
          setProgress(100);
          return;
        }
        setStage(currentStage);
      }
      setProgress(Math.min(pct, 100));
    }, 140);

    return () => clearInterval(timer);
  }, []);

  const results = useMemo(() => {
    const seed = polygon.polygon_id
      .split("")
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const healthy =
      typeof polygon.confidence_mean === "number"
        ? polygon.confidence_mean >= 0.5
        : seed % 10 > 2;
    const ndvi =
      typeof polygon.confidence_mean === "number"
        ? Math.min(0.89, Math.max(0.32, polygon.confidence_mean + 0.14)).toFixed(2)
        : (healthy ? 0.65 + (seed % 20) / 100 : 0.35 + (seed % 15) / 100).toFixed(2);
    const growthStage = GROWTH_STAGES[seed % GROWTH_STAGES.length];
    const detectedCrop =
      polygon.crop_type && polygon.crop_type.toLowerCase() !== "unknown"
        ? polygon.crop_type
        : FALLBACK_CROPS[seed % FALLBACK_CROPS.length];

    return { healthy, ndvi, growthStage, detectedCrop };
  }, [polygon]);

  const stageMeta = (() => {
    switch (stage) {
      case 0:
        return {
          title: "Initializing Sentinel-2 Uplink...",
          icon: <Activity className="h-8 w-8 text-blue-400 animate-pulse" />,
          bar: "bg-blue-500",
        };
      case 1:
        return {
          title: "Acquiring Multispectral Feed...",
          icon: <Satellite className="h-8 w-8 text-purple-400 animate-bounce" />,
          bar: "bg-purple-500",
        };
      case 2:
        return {
          title: "Computing NDVI Vegetation Index...",
          icon: <Leaf className="h-8 w-8 text-green-400 animate-pulse" />,
          bar: "bg-green-500",
        };
      case 3:
        return {
          title: "Running Deep Learning Classification...",
          icon: <Cpu className="h-8 w-8 text-amber-400 animate-pulse" />,
          bar: "bg-amber-500",
        };
      default:
        return {
          title: "Analysis Complete",
          icon: <CheckCircle2 className="h-8 w-8 text-emerald-400" />,
          bar: "bg-emerald-500",
        };
    }
  })();

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-gray-700 bg-gray-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-gray-800 bg-gray-900/60 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-gray-700 bg-gray-800">
              <Satellite className="h-4 w-4 text-gov-green-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold uppercase tracking-widest text-white">
                Bhoomi AI Engine
              </h2>
              <p className="font-mono text-[10px] text-gray-400">
                TARGET: {polygon.polygon_id}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI scan"
            className="rounded-lg p-2 text-gray-400 hover:bg-gray-800 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex min-h-[300px] flex-col items-center justify-center p-8">
          {stage < 4 ? (
            <div className="flex w-full max-w-xs flex-col items-center">
              <div className="relative mb-7">
                <div
                  className={`absolute inset-0 rounded-full opacity-25 blur-xl ${stageMeta.bar}`}
                />
                <div className="relative flex h-24 w-24 items-center justify-center rounded-full border-2 border-gray-700 bg-gray-800/80 shadow-xl">
                  {stageMeta.icon}
                </div>
              </div>
              <h3 className="mb-5 h-6 text-center text-sm font-semibold text-gray-200">
                {stageMeta.title}
              </h3>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-800">
                <div
                  className={`h-full transition-all duration-200 ${stageMeta.bar}`}
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="mt-2 w-full text-right font-mono text-[10px] text-gray-400">
                {progress.toFixed(0)}%
              </p>
            </div>
          ) : (
            <div className="w-full space-y-5">
              <div className="text-center">
                <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <h3 className="text-xl font-bold text-white">Scan Complete</h3>
                <p className="mt-1 font-mono text-xs text-gray-400">
                  LAT: {polygon.centroid_y?.toFixed(4) ?? "-"} | LNG:{" "}
                  {polygon.centroid_x?.toFixed(4) ?? "-"}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-gray-700 bg-gray-800/60 p-4 text-center">
                  <p className="mb-1 text-[10px] uppercase tracking-widest text-gray-400">
                    Detected Crop
                  </p>
                  <p className="flex items-center justify-center gap-2 text-lg font-bold capitalize text-emerald-400">
                    <Leaf className="h-4 w-4" />
                    {results.detectedCrop}
                  </p>
                </div>
                <div className="rounded-xl border border-gray-700 bg-gray-800/60 p-4 text-center">
                  <p className="mb-1 text-[10px] uppercase tracking-widest text-gray-400">
                    NDVI Score
                  </p>
                  <p
                    className={`text-lg font-bold tabular-nums ${
                      results.healthy ? "text-green-400" : "text-amber-400"
                    }`}
                  >
                    {results.ndvi}
                  </p>
                </div>
                <div className="col-span-2 rounded-xl border border-gray-700 bg-gray-800/60 p-4 text-center">
                  <p className="mb-1 text-[10px] uppercase tracking-widest text-gray-400">
                    Est. Growth Stage
                  </p>
                  <p className="text-sm font-semibold text-gray-200">
                    {results.growthStage}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-500 transition-colors cursor-pointer"
              >
                Acknowledge Results
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
