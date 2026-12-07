"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import {
  fetchPolygonById,
  fetchPolygonsInBounds,
  fetchPolygonsPage,
  type ViewportBounds,
} from "@/lib/supabase";
import { useLanguage } from "@/components/LanguageProvider";
import BhoomiMap, { type ColorMode } from "@/components/map/BhoomiMap";
import PolygonSidebar from "@/components/map/PolygonSidebar";
import GpsDetectModal from "@/components/map/GpsDetectModal";
import type { PolygonRecord } from "@/types/polygon";

function MapViewContent() {
  const searchParams = useSearchParams();
  const { t } = useLanguage();

  const initialParcel = searchParams.get("parcel");
  const initialDispute = searchParams.get("dispute") === "true";
  const initialGps = searchParams.get("gps") === "true";
  const demoParam = searchParams.get("demo");
  const initialDemo =
    demoParam === "verified" || demoParam === "conflict" ? demoParam : null;

  const [polygons, setPolygons] = useState<PolygonRecord[]>([]);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [selectedPolygonId, setSelectedPolygonId] = useState<string | null>(
    initialParcel
  );
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [gpsModalOpen, setGpsModalOpen] = useState(initialGps);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [colorMode, setColorMode] = useState<ColorMode>("status");
  const [scanningViewport, setScanningViewport] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const res = await fetchPolygonsPage({ limit: 60, offset: 0 });
        if (!active) return;

        let list = res.data;
        if (
          initialParcel &&
          !list.some((item) => item.polygon_id === initialParcel)
        ) {
          const single = await fetchPolygonById(initialParcel);
          if (single && active) {
            list = [single, ...list];
          }
        }

        setPolygons(list);
        setTotalCount(res.totalCount);
        setOffset(res.data.length);
        setHasMore(res.data.length === 60);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load polygon data"
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [initialParcel]);

  const handleLoadMore = useCallback(
    async (batchSize = 60) => {
      if (loadingMore || !hasMore) return;
      try {
        setLoadingMore(true);
        const res = await fetchPolygonsPage({ limit: batchSize, offset });
        setPolygons((prev) => {
          const seen = new Set(prev.map((p) => p.polygon_id));
          const fresh = res.data.filter((p) => !seen.has(p.polygon_id));
          return [...prev, ...fresh];
        });
        if (res.totalCount !== null) setTotalCount(res.totalCount);
        setOffset((prev) => prev + res.data.length);
        setHasMore(res.data.length === batchSize);
      } catch (err) {
        console.error("Failed to load more polygons:", err);
      } finally {
        setLoadingMore(false);
      }
    },
    [offset, loadingMore, hasMore]
  );

  const handleScanViewport = useCallback(async (bounds: ViewportBounds) => {
    try {
      setScanningViewport(true);
      const areaPolygons = await fetchPolygonsInBounds(bounds, 150);
      setPolygons((prev) => {
        const seen = new Set(prev.map((p) => p.polygon_id));
        const fresh = areaPolygons.filter((p) => !seen.has(p.polygon_id));
        return fresh.length > 0 ? [...prev, ...fresh] : prev;
      });
    } catch (err) {
      console.error("Viewport scan failed:", err);
    } finally {
      setScanningViewport(false);
    }
  }, []);

  const handleSelectMatchedFromGps = async (id: string) => {
    if (!polygons.some((p) => p.polygon_id === id)) {
      try {
        const single = await fetchPolygonById(id);
        if (single) {
          setPolygons((prev) => [single, ...prev]);
        }
      } catch {
        // ignore if fetch fails
      }
    }
    setSelectedPolygonId(id);
  };

  return (
    <div id="main-content" className="flex h-[calc(100vh-100px)] overflow-hidden bg-[#FAF7F2]">
      {sidebarOpen && (
        <div className="hidden md:flex w-80 lg:w-88 shrink-0">
          <PolygonSidebar
            polygons={polygons}
            totalCount={totalCount}
            selectedPolygonId={selectedPolygonId}
            onPolygonSelect={setSelectedPolygonId}
            onLoadMore={handleLoadMore}
            hasMore={hasMore}
            loadingMore={loadingMore}
          />
        </div>
      )}

      <div className="relative flex-1">
        {/* Desktop Sidebar Collapse Toggle */}
        <button
          type="button"
          onClick={() => setSidebarOpen((prev) => !prev)}
          title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          aria-label="Toggle polygon sidebar"
          className="hidden md:flex absolute top-4 left-4 z-10 cursor-pointer items-center gap-1.5 rounded-md border border-[#DFD5C7] bg-white/95 px-3 py-2 text-xs font-semibold text-[#1A1A1A] shadow-md transition-colors hover:bg-[#FAF6F0]"
        >
          {sidebarOpen ? (
            <PanelLeftClose className="h-4 w-4 text-[#8B4513]" />
          ) : (
            <PanelLeftOpen className="h-4 w-4 text-[#8B4513]" />
          )}
          <span className="tabular-nums">
            {polygons.length}
            {totalCount ? ` / ${totalCount.toLocaleString()}` : ""}
          </span>
        </button>

        {error ? (
          <div className="flex h-full items-center justify-center p-8">
            <div className="max-w-md rounded-2xl border-2 border-dashed border-red-200 bg-red-50 p-8 text-center">
              <h3 className="text-lg font-semibold text-red-900">
                Data Loading Error
              </h3>
              <p className="mt-2 text-sm text-red-600">{error}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-4 cursor-pointer rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Retry
              </button>
            </div>
          </div>
        ) : (
          <BhoomiMap
            polygons={polygons}
            selectedPolygonId={selectedPolygonId}
            onPolygonSelect={(poly) =>
              setSelectedPolygonId(poly ? poly.polygon_id : null)
            }
            loading={loading}
            initialDisputeMode={initialDispute}
            initialDemo={initialDemo}
            onOpenGpsModal={() => setGpsModalOpen(true)}
            onScanViewport={handleScanViewport}
            scanningViewport={scanningViewport}
            colorMode={colorMode}
            onColorModeChange={setColorMode}
          />
        )}

        {/* Dynamic Bottom-Left Map Legend */}
        <div className="absolute bottom-11 left-4 z-10 rounded-md border border-[#DFD5C7] bg-white/95 p-3.5 shadow-md">
          <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-600">
            {t("legendTitle")} ({colorMode})
          </h3>
          {colorMode === "status" ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <div
                  className="h-3 w-3 rounded-sm border shadow-sm"
                  style={{
                    backgroundColor: "#FFD70066",
                    borderColor: "#FFD700",
                  }}
                />
                <span className="text-[11px] font-semibold text-gray-800">
                  {t("legendVerified")}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex h-3 w-3 overflow-hidden rounded-sm border border-gray-300 opacity-85">
                  <div className="flex-1 bg-[#FF6B6B]" />
                  <div className="flex-1 bg-[#4ECDC4]" />
                  <div className="flex-1 bg-[#45B7D1]" />
                </div>
                <span className="text-[11px] text-gray-600">
                  {t("legendPending")}
                </span>
              </div>
            </div>
          ) : colorMode === "confidence" ? (
            <div className="space-y-1 text-[11px] text-gray-700">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" />
                <span>High (≥ 70%)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#14B8A6]" />
                <span>Good (55–69%)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
                <span>Moderate (45–54%)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#F43F5E]" />
                <span>Low (&lt; 45%)</span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-gray-700">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#EAB308]" />
                Wheat
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" />
                Rice
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#EC4899]" />
                Cotton
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#64748B]" />
                Unassigned
              </span>
            </div>
          )}
        </div>

        {/* Mobile Sidebar Toggle */}
        <div className="md:hidden absolute top-4 left-4 z-10">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl border border-gray-200 bg-white/95 px-3.5 py-2 text-xs font-semibold text-gray-700 shadow-lg backdrop-blur-md">
              <Menu className="h-4 w-4" />
              Polygons ({polygons.length})
            </summary>
            <div className="mt-2 max-h-96 w-72 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl">
              <PolygonSidebar
                polygons={polygons}
                totalCount={totalCount}
                selectedPolygonId={selectedPolygonId}
                onPolygonSelect={setSelectedPolygonId}
                onLoadMore={handleLoadMore}
                hasMore={hasMore}
                loadingMore={loadingMore}
              />
            </div>
          </details>
        </div>
      </div>

      {gpsModalOpen && (
        <GpsDetectModal
          onClose={() => setGpsModalOpen(false)}
          onSelectMatchedPolygon={handleSelectMatchedFromGps}
        />
      )}
    </div>
  );
}

export default function MapViewPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[calc(100vh-100px)] items-center justify-center bg-[#FAF7F2]">
          <div className="flex flex-col items-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#DFD5C7] border-t-[#8B4513]" />
            <p className="text-sm font-medium text-stone-600">Loading Map...</p>
          </div>
        </div>
      }
    >
      <MapViewContent />
    </Suspense>
  );
}
