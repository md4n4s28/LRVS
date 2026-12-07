"use client";

import React, { useState } from "react";
import { Compass, Crosshair, MapPin, Navigation, X } from "lucide-react";
import { detectAndAssignPolygon } from "@/lib/supabase";
import type { DetectPolygonResult } from "@/types/polygon";

export default function GpsDetectModal({
  onClose,
  onSelectMatchedPolygon,
}: {
  onClose: () => void;
  onSelectMatchedPolygon: (polygonId: string) => void;
}) {
  const [lat, setLat] = useState("29.4045");
  const [lng, setLng] = useState("76.1883");
  const [gpsScore, setGpsScore] = useState("0.85");
  const [compassDeg, setCompassDeg] = useState("45");
  const [cropType, setCropType] = useState("wheat");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<DetectPolygonResult[] | null>(null);

  const handleUseBrowserGps = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setError(null);
      },
      () => {
        setError("Device GPS unavailable on HTTP; using sample field coordinates.");
      }
    );
  };

  const handleDetect = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await detectAndAssignPolygon({
        user_lat: parseFloat(lat),
        user_lng: parseFloat(lng),
        gps_score: parseFloat(gpsScore),
        compass_deg: parseFloat(compassDeg),
        input_crop_type: cropType.trim() || "wheat",
      });
      setResults(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run RPC detection");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md overflow-hidden rounded-lg border border-[#E5DDD3] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#183F63] bg-[#0E3150] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Crosshair className="h-5 w-5 text-amber-300" />
            <div>
              <h2 className="text-sm font-bold">GPS Field Polygon Matcher</h2>
              <p className="text-[11px] text-slate-300">
                Spatial coordinate &amp; bearing parcel lookup
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close GPS matcher"
            className="cursor-pointer rounded p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleDetect} className="space-y-4 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Field Coordinates
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setLat("29.4045");
                  setLng("76.1883");
                  setCompassDeg("45");
                  setCropType("wheat");
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#DFD5C7] bg-[#FAF6F0] px-2.5 py-1 text-[11px] font-semibold text-[#723814] hover:bg-[#F3EAE0]"
              >
                <MapPin className="h-3 w-3 text-[#8B4513]" />
                Sample Field
              </button>
              <button
                type="button"
                onClick={handleUseBrowserGps}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#DFD5C7] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0E3150] hover:bg-slate-50"
              >
                <Navigation className="h-3 w-3 text-[#8B4513]" />
                My GPS
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">
                Latitude (user_lat)
              </label>
              <input
                type="number"
                step="any"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                required
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 font-mono text-sm outline-none focus:border-navy-500 focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">
                Longitude (user_lng)
              </label>
              <input
                type="number"
                step="any"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                required
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 font-mono text-sm outline-none focus:border-navy-500 focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">
                GPS Score (0-1)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="1"
                value={gpsScore}
                onChange={(e) => setGpsScore(e.target.value)}
                required
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 font-mono text-sm outline-none focus:border-navy-500 focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">
                Compass (deg)
              </label>
              <div className="relative">
                <Compass className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                <input
                  type="number"
                  step="1"
                  min="0"
                  max="360"
                  value={compassDeg}
                  onChange={(e) => setCompassDeg(e.target.value)}
                  required
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2 pl-8 pr-3 font-mono text-sm outline-none focus:border-navy-500 focus:bg-white"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              Input Crop Type
            </label>
            <input
              type="text"
              value={cropType}
              onChange={(e) => setCropType(e.target.value)}
              placeholder="wheat, rice, cotton..."
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm outline-none focus:border-navy-500 focus:bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full cursor-pointer rounded-md bg-[#8B4513] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#723814] disabled:opacity-50"
          >
            {loading ? "Detecting Best Matching Polygon..." : "Detect & Assign Polygon"}
          </button>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          {results && (
            <div className="space-y-2 rounded-xl border border-gov-green-200 bg-gov-green-50/70 p-3.5">
              <p className="text-xs font-bold uppercase tracking-wider text-gov-green-700">
                RPC Match Result
              </p>
              {results.length === 0 ? (
                <p className="text-xs text-gray-600">No matching polygon found nearby.</p>
              ) : (
                results.map((item, idx) => (
                  <div
                    key={idx}
                    className="space-y-1.5 rounded-lg border border-gray-200 bg-white p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-gray-900">
                        {item.matched_polygon_id || "Unknown ID"}
                      </span>
                      {item.match_type && (
                        <span className="rounded-full bg-navy-50 px-2 py-0.5 text-[10px] font-semibold text-navy-700">
                          {item.match_type}
                        </span>
                      )}
                    </div>
                    {typeof item.distance_meters === "number" && (
                      <p className="text-gray-600">
                        Distance: <strong>{item.distance_meters.toFixed(1)} m</strong>
                      </p>
                    )}
                    {item.matched_polygon_id && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectMatchedPolygon(item.matched_polygon_id!);
                          onClose();
                        }}
                        className="mt-1 inline-flex cursor-pointer items-center gap-1 rounded-lg bg-gov-green-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-gov-green-700"
                      >
                        <MapPin className="h-3 w-3" />
                        Fly to Matched Parcel
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
