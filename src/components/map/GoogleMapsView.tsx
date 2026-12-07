"use client";

import React, { useEffect, useRef, useState } from "react";
import { computeOverlapSqMeters, parseWktToPolygon } from "@/lib/wkt";
import type { PolygonRecord } from "@/types/polygon";

interface GoogleMapsGlobal {
  maps: {
    Map: new (el: HTMLElement, opts: Record<string, unknown>) => GoogleMapInstance;
    Polygon: new (opts: Record<string, unknown>) => GooglePolygonInstance;
    LatLngBounds: new () => {
      extend: (latLng: { lat: number; lng: number }) => void;
    };
  };
}

interface GoogleMapInstance {
  fitBounds: (bounds: unknown, padding?: number) => void;
  panTo: (latLng: { lat: number; lng: number }) => void;
  setZoom: (z: number) => void;
  getBounds: () => {
    getNorthEast: () => { lat: () => number; lng: () => number };
    getSouthWest: () => { lat: () => number; lng: () => number };
  } | null;
  addListener: (event: string, cb: () => void) => void;
}

interface GooglePolygonInstance {
  setMap: (map: GoogleMapInstance | null) => void;
  setOptions: (opts: Record<string, unknown>) => void;
  addListener: (event: string, cb: () => void) => void;
}

function loadGoogleMapsScript(apiKey: string): Promise<GoogleMapsGlobal> {
  const win = window as unknown as { google?: GoogleMapsGlobal };
  if (win.google?.maps) {
    return Promise.resolve(win.google);
  }
  return new Promise((resolve, reject) => {
    const existing = document.getElementById("google-maps-sdk");
    if (existing) {
      existing.addEventListener("load", () => {
        if (win.google?.maps) resolve(win.google);
        else reject(new Error("Google Maps SDK failed to initialize"));
      });
      return;
    }
    const script = document.createElement("script");
    script.id = "google-maps-sdk";
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (win.google?.maps) resolve(win.google);
      else reject(new Error("Google Maps SDK unavailable"));
    };
    script.onerror = () => reject(new Error("Failed to load Google Maps script"));
    document.head.appendChild(script);
  });
}

export default function GoogleMapsView({
  apiKey,
  polygons,
  selectedPolygonId,
  disputeMode,
  disputeSelection,
  colorMode,
  fitTrigger = 0,
  getColor,
  onSelectPolygon,
  onHoverPolygon,
  onViewportChange,
}: {
  apiKey: string;
  polygons: PolygonRecord[];
  selectedPolygonId: string | null;
  disputeMode: boolean;
  disputeSelection: PolygonRecord[];
  colorMode: string;
  fitTrigger?: number;
  getColor: (poly: PolygonRecord, idx: number) => string;
  onSelectPolygon: (poly: PolygonRecord) => void;
  onHoverPolygon: (poly: PolygonRecord | null) => void;
  onViewportChange?: (bounds: {
    west: number;
    south: number;
    east: number;
    north: number;
  }) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<GoogleMapInstance | null>(null);
  const overlaysRef = useRef<GooglePolygonInstance[]>([]);
  const boundsRef = useRef<unknown>(null);
  const hasFittedInitialRef = useRef(false);

  const getColorRef = useRef(getColor);
  const onSelectRef = useRef(onSelectPolygon);
  const onHoverRef = useRef(onHoverPolygon);
  const onViewportRef = useRef(onViewportChange);

  useEffect(() => {
    getColorRef.current = getColor;
  }, [getColor]);

  useEffect(() => {
    onSelectRef.current = onSelectPolygon;
  }, [onSelectPolygon]);

  useEffect(() => {
    onHoverRef.current = onHoverPolygon;
  }, [onHoverPolygon]);

  useEffect(() => {
    onViewportRef.current = onViewportChange;
  }, [onViewportChange]);

  const [sdkReady, setSdkReady] = useState(false);
  const [sdkError, setSdkError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadGoogleMapsScript(apiKey)
      .then((g) => {
        if (!active || !containerRef.current) return;
        const map = new g.maps.Map(containerRef.current, {
          center: { lat: 29.404, lng: 76.188 },
          zoom: 16,
          mapTypeId: "hybrid",
          tilt: 0,
          gestureHandling: "greedy",
          isFractionalZoomEnabled: true,
          zoomControl: true,
          rotateControl: true,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
        });
        mapRef.current = map;
        map.addListener("idle", () => {
          const b = map.getBounds();
          if (!b || !onViewportRef.current) return;
          const ne = b.getNorthEast();
          const sw = b.getSouthWest();
          onViewportRef.current({
            west: sw.lng(),
            south: sw.lat(),
            east: ne.lng(),
            north: ne.lat(),
          });
        });
        setSdkReady(true);
      })
      .catch((err) => {
        if (active) {
          setSdkError(
            err instanceof Error ? err.message : "Unable to load Google Maps"
          );
        }
      });
    return () => {
      active = false;
      hasFittedInitialRef.current = false;
    };
  }, [apiKey]);

  // Render / update polygon overlays WITHOUT touching camera bounds
  useEffect(() => {
    const win = window as unknown as { google?: GoogleMapsGlobal };
    const map = mapRef.current;
    if (!sdkReady || !map || !win.google?.maps) return;

    overlaysRef.current.forEach((ov) => ov.setMap(null));
    overlaysRef.current = [];

    const g = win.google;
    const bounds = new g.maps.LatLngBounds();
    let hasBounds = false;

    polygons.forEach((poly, idx) => {
      const parsed = parseWktToPolygon(poly.geometry_wkt);
      if (!parsed) return;

      const paths = parsed.coordinates.map((ring) =>
        ring.map(([lng, lat]) => {
          bounds.extend({ lat, lng });
          hasBounds = true;
          return { lat, lng };
        })
      );

      const isSelected = disputeMode
        ? disputeSelection.some((d) => d.polygon_id === poly.polygon_id)
        : poly.polygon_id === selectedPolygonId;

      const color = getColorRef.current(poly, idx);
      const gmPoly = new g.maps.Polygon({
        paths,
        strokeColor: isSelected ? "#22c55e" : color,
        strokeOpacity: 0.95,
        strokeWeight: isSelected ? 3.5 : 2,
        fillColor: color,
        fillOpacity: isSelected ? 0.35 : 0.18,
        map,
      });

      gmPoly.addListener("mouseover", () => {
        gmPoly.setOptions({ fillOpacity: 0.38, strokeWeight: 3 });
        onHoverRef.current(poly);
      });
      gmPoly.addListener("mouseout", () => {
        gmPoly.setOptions({
          fillOpacity: isSelected ? 0.35 : 0.18,
          strokeWeight: isSelected ? 3.5 : 2,
        });
        onHoverRef.current(null);
      });
      gmPoly.addListener("click", () => {
        onSelectRef.current(poly);
      });

      overlaysRef.current.push(gmPoly);
    });

    boundsRef.current = hasBounds ? bounds : null;

    if (disputeMode && disputeSelection.length === 2) {
      const { intersectionFeature } = computeOverlapSqMeters(
        disputeSelection[0].geometry_wkt,
        disputeSelection[1].geometry_wkt
      );
      if (intersectionFeature) {
        const overlapPaths = intersectionFeature.geometry.coordinates.map(
          (ring) => ring.map(([lng, lat]) => ({ lat, lng }))
        );
        const overlapOverlay = new g.maps.Polygon({
          paths: overlapPaths,
          strokeColor: "#fee2e2",
          strokeOpacity: 1,
          strokeWeight: 3,
          fillColor: "#ef4444",
          fillOpacity: 0.65,
          map,
        });
        overlaysRef.current.push(overlapOverlay);
      }
    }

    if (hasBounds && !hasFittedInitialRef.current && !selectedPolygonId) {
      hasFittedInitialRef.current = true;
      map.fitBounds(bounds, 60);
    }
  }, [sdkReady, polygons, selectedPolygonId, disputeMode, disputeSelection, colorMode]);

  // Pan & zoom ONLY when selectedPolygonId changes (not on hover!)
  useEffect(() => {
    const map = mapRef.current;
    if (!sdkReady || !map || !selectedPolygonId || disputeMode) return;
    const target = polygons.find((p) => p.polygon_id === selectedPolygonId);
    if (target?.centroid_y != null && target?.centroid_x != null) {
      map.panTo({ lat: target.centroid_y, lng: target.centroid_x });
      map.setZoom(18);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sdkReady, selectedPolygonId, disputeMode]);

  useEffect(() => {
    if (fitTrigger > 0 && mapRef.current && boundsRef.current) {
      mapRef.current.fitBounds(boundsRef.current, 60);
    }
  }, [fitTrigger]);

  if (sdkError) {
    return (
      <div className="flex h-full items-center justify-center bg-gray-100 p-6 text-center">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-md">
          <h3 className="text-sm font-bold text-red-700">Google Maps Error</h3>
          <p className="mt-1 text-xs text-gray-600">{sdkError}</p>
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className="h-full w-full" />;
}
