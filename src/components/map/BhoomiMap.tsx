"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import type { Feature, FeatureCollection, Point, Polygon } from "geojson";
import {
  Box,
  ChevronDown,
  Compass,
  Crosshair,
  ExternalLink,
  Layers,
  Mountain,
  Palette,
  Play,
  Radar,
  RotateCcw,
  Scale,
  SlidersHorizontal,
  Tag,
  X,
} from "lucide-react";
import {
  computeAreaHectares,
  computeOverlapSqMeters,
  parseWktToPolygon,
} from "@/lib/wkt";
import { useLanguage } from "@/components/LanguageProvider";
import AiSatelliteScanModal from "@/components/map/AiSatelliteScanModal";
import ConflictReportModal from "@/components/map/ConflictReportModal";
import GoogleMapsView from "@/components/map/GoogleMapsView";
import ParcelInspectorDrawer from "@/components/map/ParcelInspectorDrawer";
import type { ViewportBounds } from "@/lib/supabase";
import type { PolygonRecord } from "@/types/polygon";

const MAPBOX_TOKEN = (
  process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN || ""
).trim();

const GOOGLE_MAPS_KEY =
  (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "").trim();

const POLYGON_COLORS = [
  "#22D3EE",
  "#34D399",
  "#F472B6",
  "#A78BFA",
  "#FB923C",
  "#60A5FA",
  "#4ADE80",
  "#FBBF24",
  "#E879F9",
  "#2DD4BF",
];

const CROP_PALETTE: Record<string, string> = {
  wheat: "#EAB308",
  rice: "#10B981",
  cotton: "#EC4899",
  sugarcane: "#22C55E",
  maize: "#F97316",
  mustard: "#FACC15",
};

const ESRI_HD_STYLE: mapboxgl.StyleSpecification = {
  version: 8,
  glyphs: "mapbox://fonts/mapbox/{fontstack}/{range}.pbf",
  sources: {
    "esri-imagery": {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      maxzoom: 17,
      attribution: "Esri, Maxar, Earthstar Geographics",
    },
    "esri-labels": {
      type: "raster",
      tiles: [
        "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      maxzoom: 17,
    },
  },
  layers: [
    {
      id: "esri-imagery-layer",
      type: "raster",
      source: "esri-imagery",
      paint: {
        "raster-contrast": 0.06,
        "raster-saturation": 0.08,
      },
    },
    {
      id: "esri-labels-layer",
      type: "raster",
      source: "esri-labels",
      paint: {
        "raster-opacity": 0.85,
      },
    },
  ],
};

const BASEMAP_STYLES: Array<{
  id: string;
  label: string;
  style?: string | mapboxgl.StyleSpecification;
}> = [
  { id: "esri-hd", label: "HD Sat", style: ESRI_HD_STYLE },
  {
    id: "mapbox-sat",
    label: "Mapbox",
    style: "mapbox://styles/mapbox/satellite-streets-v12",
  },
  {
    id: "streets",
    label: "Streets",
    style: "mapbox://styles/mapbox/streets-v12",
  },
  {
    id: "dark",
    label: "Dark",
    style: "mapbox://styles/mapbox/dark-v11",
  },
];

export type ColorMode = "status" | "confidence" | "crop";

interface HoverPreview {
  polygon_id: string;
  owner_name: string;
  area_hectares: number;
  confidence_mean: number | null;
}

interface BhoomiMapProps {
  polygons: PolygonRecord[];
  selectedPolygonId: string | null;
  onPolygonSelect?: (polygon: PolygonRecord | null) => void;
  loading?: boolean;
  initialDisputeMode?: boolean;
  initialDemo?: "verified" | "conflict" | null;
  onOpenGpsModal?: () => void;
  onScanViewport?: (bounds: ViewportBounds) => void;
  scanningViewport?: boolean;
  colorMode: ColorMode;
  onColorModeChange: (mode: ColorMode) => void;
}

function getParcelColor(
  poly: PolygonRecord,
  idx: number,
  colorMode: ColorMode
): string {
  if (colorMode === "confidence") {
    const c = poly.confidence_mean ?? 0;
    if (c >= 0.7) return "#10B981";
    if (c >= 0.55) return "#14B8A6";
    if (c >= 0.45) return "#F59E0B";
    return "#F43F5E";
  }

  if (colorMode === "crop") {
    const key = (poly.crop_type || "").toLowerCase();
    return CROP_PALETTE[key] || "#38BDF8";
  }

  return poly.ground_truth === true
    ? "#FFD700"
    : POLYGON_COLORS[idx % POLYGON_COLORS.length];
}

export default function BhoomiMap({
  polygons,
  selectedPolygonId,
  onPolygonSelect,
  loading = false,
  initialDisputeMode = false,
  initialDemo = null,
  onOpenGpsModal,
  onScanViewport,
  scanningViewport = false,
  colorMode,
  onColorModeChange,
}: BhoomiMapProps) {
  const { t } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const configError = !MAPBOX_TOKEN ? "Mapbox access token is missing." : null;
  const [basemap, setBasemap] = useState<string>(
    GOOGLE_MAPS_KEY ? "google" : "esri-hd"
  );
  const [useGoogleMaps, setUseGoogleMaps] = useState(Boolean(GOOGLE_MAPS_KEY));
  const [googlePromptOpen, setGooglePromptOpen] = useState(false);
  const [googleFitTrigger, setGoogleFitTrigger] = useState(0);

  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [demoMenuOpen, setDemoMenuOpen] = useState(false);
  const [is3D, setIs3D] = useState(false);
  const [extrude3D, setExtrude3D] = useState(false);
  const [showLabels, setShowLabels] = useState(false);
  const [disputeMode, setDisputeMode] = useState(
    initialDisputeMode || initialDemo === "conflict"
  );
  const [disputeSelection, setDisputeSelection] = useState<PolygonRecord[]>([]);
  const [scanPolygon, setScanPolygon] = useState<PolygonRecord | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverPreview | null>(null);
  const viewportBoundsRef = useRef<ViewportBounds | null>(null);

  const polygonsRef = useRef<PolygonRecord[]>(polygons);
  const disputeModeRef = useRef(disputeMode);
  const disputeSelRef = useRef<PolygonRecord[]>(disputeSelection);
  const onPolygonSelectRef = useRef(onPolygonSelect);
  const is3DRef = useRef(is3D);
  const extrudeRef = useRef(extrude3D);
  const showLabelsRef = useRef(showLabels);
  const colorModeRef = useRef(colorMode);
  const demoRanRef = useRef(false);

  useEffect(() => {
    polygonsRef.current = polygons;
  }, [polygons]);

  useEffect(() => {
    disputeModeRef.current = disputeMode;
  }, [disputeMode]);

  useEffect(() => {
    disputeSelRef.current = disputeSelection;
  }, [disputeSelection]);

  useEffect(() => {
    onPolygonSelectRef.current = onPolygonSelect;
  }, [onPolygonSelect]);

  useEffect(() => {
    is3DRef.current = is3D;
  }, [is3D]);

  useEffect(() => {
    extrudeRef.current = extrude3D;
  }, [extrude3D]);

  useEffect(() => {
    showLabelsRef.current = showLabels;
  }, [showLabels]);

  useEffect(() => {
    colorModeRef.current = colorMode;
  }, [colorMode]);

  // Run ?demo=verified or ?demo=conflict once polygons finish loading
  useEffect(() => {
    if (!initialDemo || demoRanRef.current || polygons.length === 0) return;
    demoRanRef.current = true;

    if (initialDemo === "verified") {
      const verified =
        polygons.find((p) => p.ground_truth === true) ?? polygons[0];
      if (verified) {
        queueMicrotask(() => onPolygonSelectRef.current?.(verified));
      }
    } else if (initialDemo === "conflict" && polygons.length >= 2) {
      queueMicrotask(() => {
        setDisputeMode(true);
        setDisputeSelection([polygons[0], polygons[1]]);
      });
    }
  }, [initialDemo, polygons]);

  const selectedPolygon = useMemo(() => {
    if (!selectedPolygonId || disputeMode) return null;
    return polygons.find((p) => p.polygon_id === selectedPolygonId) ?? null;
  }, [polygons, selectedPolygonId, disputeMode]);

  const buildGeoJson = useCallback(
    (list: PolygonRecord[], mode: ColorMode) => {
      const features: Feature<Polygon>[] = [];
      const labelFeatures: Feature<Point>[] = [];

      list.forEach((poly, idx) => {
        const parsed = parseWktToPolygon(poly.geometry_wkt);
        if (!parsed) return;

        const color = getParcelColor(poly, idx, mode);
        const areaHa =
          poly.area_hectares ?? computeAreaHectares(poly.geometry_wkt);
        const conf =
          typeof poly.confidence_mean === "number" ? poly.confidence_mean : 0.5;
        const extrudeHeight = poly.ground_truth
          ? 16 + conf * 18
          : 6 + conf * 14;
        const cx = poly.centroid_x ?? parsed.coordinates[0][0][0];
        const cy = poly.centroid_y ?? parsed.coordinates[0][0][1];

        features.push({
          type: "Feature",
          properties: {
            polygon_id: poly.polygon_id,
            owner_name: poly.owner_name || "Not Assigned",
            bho_id: poly.bho_id || "-",
            field_label: poly.field_label || "-",
            crop_type: poly.crop_type || "Not Assigned",
            ground_truth: Boolean(poly.ground_truth),
            confidence_mean: poly.confidence_mean ?? null,
            centroid_x: cx,
            centroid_y: cy,
            area_hectares: areaHa,
            color,
            opacity: poly.ground_truth ? 0.24 : 0.16,
            height: extrudeHeight,
          },
          geometry: {
            type: "Polygon",
            coordinates: parsed.coordinates,
          },
        });

        labelFeatures.push({
          type: "Feature",
          properties: {
            polygon_id: poly.polygon_id,
            label: `${poly.polygon_id.replace("field_", "#")} • ${
              poly.owner_name || "Unassigned"
            }`,
          },
          geometry: {
            type: "Point",
            coordinates: [cx, cy],
          },
        });
      });

      return {
        polygonsFC: {
          type: "FeatureCollection",
          features,
        } as FeatureCollection<Polygon>,
        labelsFC: {
          type: "FeatureCollection",
          features: labelFeatures,
        } as FeatureCollection<Point>,
      };
    },
    []
  );

  const attachLayers = useCallback(
    (map: mapboxgl.Map) => {
      try {
        if (!map.getSource("mapbox-dem")) {
          map.addSource("mapbox-dem", {
            type: "raster-dem",
            url: "mapbox://mapbox.mapbox-terrain-dem-v1",
            tileSize: 512,
            maxzoom: 14,
          });
        }
        map.setTerrain(
          is3DRef.current ? { source: "mapbox-dem", exaggeration: 1.5 } : null
        );
      } catch {
        // Ignore if style doesn't support DEM
      }

      const { polygonsFC, labelsFC } = buildGeoJson(
        polygonsRef.current,
        colorModeRef.current
      );

      if (map.getSource("polygons")) {
        (map.getSource("polygons") as mapboxgl.GeoJSONSource).setData(polygonsFC);
      } else {
        map.addSource("polygons", {
          type: "geojson",
          data: polygonsFC,
          generateId: true,
        });
      }

      if (map.getSource("polygon-labels")) {
        (map.getSource("polygon-labels") as mapboxgl.GeoJSONSource).setData(
          labelsFC
        );
      } else {
        map.addSource("polygon-labels", {
          type: "geojson",
          data: labelsFC,
        });
      }

      if (!map.getSource("dispute-overlap")) {
        map.addSource("dispute-overlap", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
      }

      if (!map.getLayer("polygons-fill")) {
        map.addLayer({
          id: "polygons-fill",
          type: "fill",
          source: "polygons",
          layout: {
            visibility: extrudeRef.current ? "none" : "visible",
          },
          paint: {
            "fill-color": ["get", "color"],
            "fill-opacity": ["get", "opacity"],
          },
        });

        map.addLayer({
          id: "polygons-extrude",
          type: "fill-extrusion",
          source: "polygons",
          layout: {
            visibility: extrudeRef.current ? "visible" : "none",
          },
          paint: {
            "fill-extrusion-color": ["get", "color"],
            "fill-extrusion-height": ["get", "height"],
            "fill-extrusion-base": 0,
            "fill-extrusion-opacity": 0.58,
          },
        });

        map.addLayer({
          id: "polygons-outline",
          type: "line",
          source: "polygons",
          paint: {
            "line-color": ["get", "color"],
            "line-width": 2,
          },
        });

        map.addLayer({
          id: "polygons-hover-fill",
          type: "fill",
          source: "polygons",
          paint: {
            "fill-color": ["get", "color"],
            "fill-opacity": 0.35,
          },
          filter: ["==", ["get", "polygon_id"], ""],
        });

        map.addLayer({
          id: "polygons-hover",
          type: "line",
          source: "polygons",
          paint: {
            "line-color": "#ffffff",
            "line-width": 3.5,
          },
          filter: ["==", ["get", "polygon_id"], ""],
        });

        map.addLayer({
          id: "polygons-selected",
          type: "line",
          source: "polygons",
          paint: {
            "line-color": "#22c55e",
            "line-width": 4,
          },
          filter: ["==", ["get", "polygon_id"], ""],
        });

        map.addLayer({
          id: "dispute-overlap-fill",
          type: "fill",
          source: "dispute-overlap",
          paint: {
            "fill-color": "#ef4444",
            "fill-opacity": 0.6,
          },
        });

        map.addLayer({
          id: "dispute-overlap-line",
          type: "line",
          source: "dispute-overlap",
          paint: {
            "line-color": "#fee2e2",
            "line-width": 3,
          },
        });

        if (map.getStyle()?.glyphs) {
          map.addLayer({
            id: "polygons-labels",
            type: "symbol",
            source: "polygon-labels",
            minzoom: 16.5,
            layout: {
              visibility: showLabelsRef.current ? "visible" : "none",
              "text-field": ["get", "label"],
              "text-font": ["Open Sans Semibold", "Arial Unicode MS Regular"],
              "text-size": 11,
              "text-anchor": "center",
              "text-allow-overlap": false,
            },
            paint: {
              "text-color": "#ffffff",
              "text-halo-color": "#0c1b33",
              "text-halo-width": 1.6,
            },
          });
        }

        const handleMouseMove = (e: mapboxgl.MapLayerMouseEvent) => {
          const props = e.features?.[0]?.properties;
          if (!props) return;
          const pid = String(props.polygon_id);
          map.setFilter("polygons-hover", ["==", ["get", "polygon_id"], pid]);
          map.setFilter("polygons-hover-fill", ["==", ["get", "polygon_id"], pid]);
          map.getCanvas().style.cursor = "pointer";
          setHoverInfo({
            polygon_id: pid,
            owner_name: String(props.owner_name || "Not Assigned"),
            area_hectares: Number(props.area_hectares || 0),
            confidence_mean:
              props.confidence_mean !== null && props.confidence_mean !== undefined
                ? Number(props.confidence_mean)
                : null,
          });
        };

        const handleMouseLeave = () => {
          map.setFilter("polygons-hover", ["==", ["get", "polygon_id"], ""]);
          map.setFilter("polygons-hover-fill", ["==", ["get", "polygon_id"], ""]);
          map.getCanvas().style.cursor = "";
          setHoverInfo(null);
        };

        const handleClick = (e: mapboxgl.MapLayerMouseEvent) => {
          const props = e.features?.[0]?.properties;
          if (!props) return;
          const pid = String(props.polygon_id);
          const matched = polygonsRef.current.find((p) => p.polygon_id === pid);

          if (disputeModeRef.current) {
            if (!matched) return;
            const current = disputeSelRef.current;
            if (
              current.length < 2 &&
              !current.find((item) => item.polygon_id === pid)
            ) {
              setDisputeSelection([...current, matched]);
            }
            return;
          }

          if (matched && onPolygonSelectRef.current) {
            onPolygonSelectRef.current(matched);
          }
        };

        for (const layerId of ["polygons-fill", "polygons-extrude"]) {
          map.on("mousemove", layerId, handleMouseMove);
          map.on("mouseleave", layerId, handleMouseLeave);
          map.on("click", layerId, handleClick);
        }
      }
    },
    [buildGeoJson]
  );

  useEffect(() => {
    if (!containerRef.current || !MAPBOX_TOKEN || useGoogleMaps) return;

    mapboxgl.accessToken = MAPBOX_TOKEN;

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: ESRI_HD_STYLE,
      center: [76.188, 29.404],
      zoom: 16,
      pitch: 0,
      bearing: 0,
      antialias: true,
    });

    map.addControl(new mapboxgl.FullscreenControl(), "bottom-right");
    if (window.isSecureContext) {
      map.addControl(
        new mapboxgl.GeolocateControl({
          positionOptions: { enableHighAccuracy: true },
          trackUserLocation: true,
        }),
        "bottom-right"
      );
    }
    map.addControl(
      new mapboxgl.NavigationControl({ visualizePitch: true }),
      "bottom-right"
    );
    map.addControl(
      new mapboxgl.ScaleControl({ maxWidth: 110, unit: "metric" }),
      "bottom-left"
    );

    mapRef.current = map;

    map.on("load", () => {
      setMapReady(true);
      attachLayers(map);
    });

    map.on("style.load", () => {
      attachLayers(map);
    });

    map.on("moveend", () => {
      const b = map.getBounds();
      if (!b) return;
      viewportBoundsRef.current = {
        west: b.getWest(),
        south: b.getSouth(),
        east: b.getEast(),
        north: b.getNorth(),
      };
    });

    return () => {
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useGoogleMaps]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || polygons.length === 0 || useGoogleMaps) return;

    const { polygonsFC, labelsFC } = buildGeoJson(polygons, colorMode);
    const polySrc = map.getSource("polygons") as mapboxgl.GeoJSONSource | undefined;
    const lblSrc = map.getSource("polygon-labels") as mapboxgl.GeoJSONSource | undefined;

    if (polySrc && lblSrc) {
      polySrc.setData(polygonsFC);
      lblSrc.setData(labelsFC);
    } else {
      attachLayers(map);
    }
  }, [polygons, colorMode, mapReady, useGoogleMaps, buildGeoJson, attachLayers]);

  const hasFittedInitialRef = useRef(false);
  useEffect(() => {
    const map = mapRef.current;
    if (
      !map ||
      !mapReady ||
      polygons.length === 0 ||
      hasFittedInitialRef.current ||
      useGoogleMaps
    )
      return;
    hasFittedInitialRef.current = true;
    if (selectedPolygonId) return;

    const bounds = new mapboxgl.LngLatBounds();
    let extended = false;
    for (const p of polygons) {
      if (typeof p.centroid_x === "number" && typeof p.centroid_y === "number") {
        bounds.extend([p.centroid_x, p.centroid_y]);
        extended = true;
      }
    }
    if (extended) {
      map.fitBounds(bounds, {
        padding: { top: 70, bottom: 70, left: 70, right: 70 },
        maxZoom: 16.5,
        duration: 800,
      });
    }
  }, [polygons, mapReady, selectedPolygonId, useGoogleMaps]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || useGoogleMaps) return;
    if (map.getLayer("polygons-fill") && map.getLayer("polygons-extrude")) {
      map.setLayoutProperty(
        "polygons-fill",
        "visibility",
        extrude3D ? "none" : "visible"
      );
      map.setLayoutProperty(
        "polygons-extrude",
        "visibility",
        extrude3D ? "visible" : "none"
      );
    }
    if (map.getLayer("polygons-labels")) {
      map.setLayoutProperty(
        "polygons-labels",
        "visibility",
        showLabels ? "visible" : "none"
      );
    }
  }, [extrude3D, showLabels, mapReady, useGoogleMaps]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || useGoogleMaps) return;

    if (map.getLayer("polygons-selected")) {
      const ids = disputeMode
        ? disputeSelection.map((d) => d.polygon_id)
        : selectedPolygonId
        ? [selectedPolygonId]
        : [];
      map.setFilter("polygons-selected", [
        "in",
        ["get", "polygon_id"],
        ["literal", ids],
      ]);
    }

    const overlapSrc = map.getSource("dispute-overlap") as
      | mapboxgl.GeoJSONSource
      | undefined;
    if (overlapSrc) {
      if (disputeMode && disputeSelection.length === 2) {
        const { intersectionFeature } = computeOverlapSqMeters(
          disputeSelection[0].geometry_wkt,
          disputeSelection[1].geometry_wkt
        );
        overlapSrc.setData({
          type: "FeatureCollection",
          features: intersectionFeature ? [intersectionFeature] : [],
        });
      } else {
        overlapSrc.setData({ type: "FeatureCollection", features: [] });
      }
    }

    if (selectedPolygonId && !disputeMode) {
      const poly = polygons.find((p) => p.polygon_id === selectedPolygonId);
      if (poly && poly.centroid_x != null && poly.centroid_y != null) {
        map.flyTo({
          center: [poly.centroid_x, poly.centroid_y],
          zoom: 17.5,
          pitch: is3D ? 55 : 0,
          bearing: is3D ? 25 : 0,
          duration: 1100,
        });
      }
    }
  }, [
    selectedPolygonId,
    polygons,
    mapReady,
    useGoogleMaps,
    disputeMode,
    disputeSelection,
    is3D,
  ]);

  const handleBasemapChange = (styleId: string) => {
    setUseGoogleMaps(false);
    setGooglePromptOpen(false);
    setBasemap(styleId);
    const chosen = BASEMAP_STYLES.find((s) => s.id === styleId);
    if (chosen?.style && mapRef.current) {
      mapRef.current.setStyle(chosen.style);
    }
  };

  const handleSelectGoogleMaps = () => {
    if (GOOGLE_MAPS_KEY) {
      setUseGoogleMaps(true);
      setBasemap("google");
    } else {
      setGooglePromptOpen((prev) => !prev);
    }
  };

  const handleToggle3D = () => {
    const next = !is3D;
    setIs3D(next);
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ pitch: next ? 55 : 0, bearing: next ? 25 : 0, duration: 650 });
    try {
      map.setTerrain(
        next ? { source: "mapbox-dem", exaggeration: 1.5 } : null
      );
    } catch {
      // ignore
    }
  };

  const handleFitAll = () => {
    if (useGoogleMaps) {
      setGoogleFitTrigger((n) => n + 1);
      return;
    }
    const map = mapRef.current;
    if (!map || polygons.length === 0) return;
    const bounds = new mapboxgl.LngLatBounds();
    let ok = false;
    for (const p of polygons) {
      if (typeof p.centroid_x === "number" && typeof p.centroid_y === "number") {
        bounds.extend([p.centroid_x, p.centroid_y]);
        ok = true;
      }
    }
    if (ok) {
      map.fitBounds(bounds, {
        padding: { top: 70, bottom: 70, left: 70, right: 70 },
        maxZoom: 16.5,
        pitch: is3D ? 45 : 0,
        bearing: 0,
        duration: 850,
      });
    }
  };

  const runDemoScenario = (scenario: "verified" | "conflict" | "gps") => {
    setDemoMenuOpen(false);
    if (scenario === "verified") {
      setDisputeMode(false);
      setDisputeSelection([]);
      const target =
        polygons.find((p) => p.ground_truth === true) ?? polygons[0];
      if (target) onPolygonSelectRef.current?.(target);
    } else if (scenario === "conflict") {
      if (polygons.length >= 2) {
        setDisputeMode(true);
        setDisputeSelection([polygons[0], polygons[1]]);
      }
    } else if (scenario === "gps") {
      onOpenGpsModal?.();
    }
  };

  const googleMapsExternalUrl = useMemo(() => {
    const target = selectedPolygon ?? polygons[0];
    const lat = target?.centroid_y ?? 29.404;
    const lng = target?.centroid_x ?? 76.188;
    return `https://www.google.com/maps/@${lat},${lng},17z/data=!3m1!1e3`;
  }, [selectedPolygon, polygons]);

  if (configError && !useGoogleMaps) {
    return (
      <div className="flex h-full min-h-[500px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-navy-200 bg-navy-50 p-8 text-center">
        <h3 className="text-lg font-semibold text-navy-900">
          Map Configuration Required
        </h3>
        <p className="mt-2 max-w-md text-sm text-navy-600">{configError}</p>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      {useGoogleMaps && GOOGLE_MAPS_KEY ? (
        <GoogleMapsView
          apiKey={GOOGLE_MAPS_KEY}
          polygons={polygons}
          selectedPolygonId={selectedPolygonId}
          disputeMode={disputeMode}
          disputeSelection={disputeSelection}
          colorMode={colorMode}
          fitTrigger={googleFitTrigger}
          getColor={(poly, idx) => getParcelColor(poly, idx, colorMode)}
          onSelectPolygon={(poly) => {
            if (disputeMode) {
              if (
                disputeSelection.length < 2 &&
                !disputeSelection.some((d) => d.polygon_id === poly.polygon_id)
              ) {
                setDisputeSelection([...disputeSelection, poly]);
              }
            } else {
              onPolygonSelectRef.current?.(poly);
            }
          }}
          onHoverPolygon={(poly) => {
            if (!poly) {
              setHoverInfo(null);
            } else {
              setHoverInfo({
                polygon_id: poly.polygon_id,
                owner_name: poly.owner_name || "Not Assigned",
                area_hectares:
                  poly.area_hectares ?? computeAreaHectares(poly.geometry_wkt),
                confidence_mean: poly.confidence_mean ?? null,
              });
            }
          }}
          onViewportChange={(bounds) => {
            viewportBoundsRef.current = bounds;
          }}
        />
      ) : (
        <div ref={containerRef} className="h-full w-full" />
      )}

      {/* Clean Single-Row Top-Right Floating GIS Toolbar */}
      <div className="absolute top-4 right-4 z-10 flex flex-col items-end gap-2">
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {/* Basemap Switcher */}
          <div className="flex items-center gap-0.5 rounded-md border border-[#DFD5C7] bg-white/95 p-1 shadow-md">
            <Layers className="mx-1.5 h-3.5 w-3.5 text-[#8B4513]" />
            <button
              type="button"
              onClick={handleSelectGoogleMaps}
              className={`cursor-pointer rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                useGoogleMaps
                  ? "bg-[#8B4513] text-white"
                  : "text-stone-600 hover:bg-[#FAF6F0]"
              }`}
            >
              Google
            </button>
            {BASEMAP_STYLES.map((style) => (
              <button
                key={style.id}
                type="button"
                onClick={() => handleBasemapChange(style.id)}
                className={`cursor-pointer rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                  basemap === style.id && !useGoogleMaps
                    ? "bg-[#8B4513] text-white"
                    : "text-stone-600 hover:bg-[#FAF6F0]"
                }`}
              >
                {style.label}
              </button>
            ))}
          </div>

          {/* Compact Color Mode Selector */}
          <div className="flex items-center gap-1 rounded-md border border-[#DFD5C7] bg-white/95 px-2.5 py-1 shadow-md">
            <Palette className="h-3.5 w-3.5 text-[#8B4513]" />
            <select
              value={colorMode}
              onChange={(e) => onColorModeChange(e.target.value as ColorMode)}
              aria-label="Color polygons by"
              className="cursor-pointer bg-transparent py-0.5 text-[11px] font-semibold text-stone-700 outline-none"
            >
              <option value="status">Color: Status</option>
              <option value="confidence">Color: Confidence</option>
              <option value="crop">Color: Crop</option>
            </select>
          </div>

          {/* Compact View Controls Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setViewMenuOpen((p) => !p);
                setDemoMenuOpen(false);
              }}
              className="flex cursor-pointer items-center gap-1 rounded-md border border-[#DFD5C7] bg-white/95 px-2.5 py-2 text-[11px] font-semibold text-stone-700 shadow-md hover:bg-[#FAF6F0]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#8B4513]" />
              View
              <ChevronDown className="h-3 w-3 text-stone-400" />
            </button>

            {viewMenuOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-44 rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl space-y-1">
                {!useGoogleMaps && (
                  <>
                    <button
                      type="button"
                      onClick={handleToggle3D}
                      className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                        is3D
                          ? "bg-navy-50 text-navy-700"
                          : "text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Mountain className="h-3.5 w-3.5" />
                        3D Terrain
                      </span>
                      <span>{is3D ? "ON" : "OFF"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setExtrude3D((p) => !p)}
                      className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                        extrude3D
                          ? "bg-indigo-50 text-indigo-700"
                          : "text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Box className="h-3.5 w-3.5" />
                        3D Extrude
                      </span>
                      <span>{extrude3D ? "ON" : "OFF"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowLabels((p) => !p)}
                      className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                        showLabels
                          ? "bg-navy-50 text-navy-700"
                          : "text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Tag className="h-3.5 w-3.5" />
                        Labels
                      </span>
                      <span>{showLabels ? "ON" : "OFF"}</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    handleFitAll();
                    setViewMenuOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset / Fit Bounds
                </button>
              </div>
            )}
          </div>

          {/* Guided Workflow Scenarios Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setDemoMenuOpen((p) => !p);
                setViewMenuOpen(false);
              }}
              className="flex cursor-pointer items-center gap-1 rounded-md border border-[#DFD5C7] bg-[#FAF6F0]/95 px-2.5 py-2 text-[11px] font-semibold text-[#723814] shadow-md hover:bg-[#F3EAE0]"
            >
              <Compass className="h-3.5 w-3.5 text-[#8B4513]" />
              Guided View
              <ChevronDown className="h-3 w-3" />
            </button>

            {demoMenuOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-52 rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl space-y-1">
                <button
                  type="button"
                  onClick={() => runDemoScenario("verified")}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-gray-700 hover:bg-navy-50"
                >
                  <Play className="h-3.5 w-3.5 text-gov-green-600" />
                  Verified Parcel Showcase
                </button>
                <button
                  type="button"
                  onClick={() => runDemoScenario("conflict")}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-gray-700 hover:bg-red-50"
                >
                  <Scale className="h-3.5 w-3.5 text-red-500" />
                  Auto-Conflict Overlap
                </button>
                <button
                  type="button"
                  onClick={() => runDemoScenario("gps")}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-gray-700 hover:bg-navy-50"
                >
                  <Crosshair className="h-3.5 w-3.5 text-navy-600" />
                  Live GPS Field RPC
                </button>
              </div>
            )}
          </div>

          {onScanViewport && (
            <button
              type="button"
              disabled={scanningViewport}
              onClick={() => {
                if (viewportBoundsRef.current) {
                  onScanViewport(viewportBoundsRef.current);
                }
              }}
              title="Fetch polygons inside current map screen"
              className="flex cursor-pointer items-center gap-1 rounded-md border border-[#DFD5C7] bg-white/95 px-2.5 py-2 text-[11px] font-semibold text-[#0E3150] shadow-md transition-colors hover:bg-[#FAF6F0] disabled:opacity-50"
            >
              <Radar className={`h-3.5 w-3.5 text-[#8B4513] ${scanningViewport ? "animate-spin" : ""}`} />
              {scanningViewport ? "Scanning..." : "Scan Area"}
            </button>
          )}

          {onOpenGpsModal && (
            <button
              type="button"
              onClick={onOpenGpsModal}
              className="flex cursor-pointer items-center gap-1 rounded-md border border-[#DFD5C7] bg-white/95 px-2.5 py-2 text-[11px] font-semibold text-[#0E3150] shadow-md transition-colors hover:bg-[#FAF6F0]"
            >
              <Crosshair className="h-3.5 w-3.5 text-[#8B4513]" />
              GPS
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const next = !disputeMode;
              setDisputeMode(next);
              if (!next) setDisputeSelection([]);
            }}
            className={`flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-2 text-[11px] font-semibold shadow-md transition-colors ${
              disputeMode
                ? "bg-red-700 text-white hover:bg-red-800"
                : "border border-[#DFD5C7] bg-white/95 text-stone-700 hover:bg-[#FAF6F0]"
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            {disputeMode ? t("cancelDispute") : t("conflictMode")}
          </button>
        </div>

        {googlePromptOpen && !GOOGLE_MAPS_KEY && (
          <div className="max-w-xs rounded-xl border border-navy-200 bg-white/95 p-3.5 text-xs shadow-xl backdrop-blur-md">
            <div className="flex items-start justify-between gap-2">
              <p className="font-bold text-navy-900">
                Google Maps Key Not Configured
              </p>
              <button
                type="button"
                onClick={() => setGooglePromptOpen(false)}
                className="cursor-pointer text-gray-400 hover:text-gray-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1 leading-relaxed text-gray-600">
              Add{" "}
              <code className="rounded bg-gray-100 px-1 font-mono text-[10px]">
                NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
              </code>{" "}
              in{" "}
              <code className="rounded bg-gray-100 px-1 font-mono text-[10px]">
                .env.local
              </code>{" "}
              to embed Google Maps Hybrid directly.
            </p>
            <a
              href={googleMapsExternalUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 rounded-lg bg-navy-700 px-3 py-1.5 text-[11px] font-semibold text-white no-underline hover:bg-navy-800"
            >
              <ExternalLink className="h-3 w-3" />
              Open This Area in Google Maps
            </a>
          </div>
        )}

        {disputeMode && disputeSelection.length < 2 && (
          <div className="max-w-xs rounded-xl border border-red-200 bg-white/95 px-4 py-3 shadow-xl backdrop-blur-md">
            <p className="flex items-center gap-1.5 text-xs font-bold text-red-700">
              <Compass className="h-3.5 w-3.5" />
              {t("disputeActive")}
            </p>
            <p className="mt-1 text-xs text-gray-600">
              Click {2 - disputeSelection.length} parcel polygon(s) on the map to
              inspect boundary overlap and shared area.
            </p>
            {disputeSelection.length === 1 && (
              <p className="mt-1.5 font-mono text-[10px] font-semibold text-navy-700">
                Party A: {disputeSelection[0].polygon_id}
              </p>
            )}
            {polygons.length >= 2 && (
              <button
                type="button"
                onClick={() => setDisputeSelection([polygons[0], polygons[1]])}
                className="mt-2.5 w-full cursor-pointer rounded-lg bg-[#8B4513] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#723814]"
              >
                Compare 2 Sample Adjacent Plots
              </button>
            )}
          </div>
        )}
      </div>

      {/* Live Hover HUD Pill */}
      {hoverInfo && (
        <div className="pointer-events-none absolute bottom-12 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-md border border-[#183F63] bg-[#0E3150]/95 px-4 py-1.5 text-xs text-white shadow-lg">
          <span className="font-mono font-bold text-gov-green-400">
            {hoverInfo.polygon_id}
          </span>
          <span className="mx-2 text-navy-400">•</span>
          <span className="font-medium">{hoverInfo.owner_name}</span>
          {hoverInfo.area_hectares > 0 && (
            <>
              <span className="mx-2 text-navy-400">•</span>
              <span className="tabular-nums">
                {hoverInfo.area_hectares.toFixed(2)} ha
              </span>
            </>
          )}
          {hoverInfo.confidence_mean !== null && (
            <>
              <span className="mx-2 text-navy-400">•</span>
              <span className="tabular-nums">
                {Math.round(hoverInfo.confidence_mean * 100)}% conf
              </span>
            </>
          )}
        </div>
      )}

      {selectedPolygon && !disputeMode && (
        <ParcelInspectorDrawer
          polygon={selectedPolygon}
          onClose={() => onPolygonSelectRef.current?.(null)}
          onRunAiScan={(poly) => setScanPolygon(poly)}
          onStartDisputeWith={(poly) => {
            setDisputeMode(true);
            setDisputeSelection([poly]);
          }}
        />
      )}

      {disputeMode && disputeSelection.length === 2 && (
        <ConflictReportModal
          polygonA={disputeSelection[0]}
          polygonB={disputeSelection[1]}
          onClose={() => setDisputeSelection([])}
        />
      )}

      {scanPolygon && (
        <AiSatelliteScanModal
          polygon={scanPolygon}
          onClose={() => setScanPolygon(null)}
        />
      )}

      {((!mapReady && !useGoogleMaps) || loading) && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-gray-100/90 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-navy-200 border-t-navy-600" />
            <p className="text-sm font-medium text-gray-600">
              {loading ? "Fetching polygon data..." : "Loading Map..."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
