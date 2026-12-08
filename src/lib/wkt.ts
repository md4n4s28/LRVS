import area from "@turf/area";
import { featureCollection, polygon as turfPolygon } from "@turf/helpers";
import intersect from "@turf/intersect";
import type { Feature, FeatureCollection, Polygon } from "geojson";
import type { PolygonRecord } from "@/types/polygon";

export interface ParsedWktPolygon {
  type: "Polygon";
  coordinates: number[][][];
}

function parseCoordinatePair(pair: string): number[] {
  const parts = pair.trim().split(/\s+/);
  return [parseFloat(parts[0]), parseFloat(parts[1])];
}

function parseRing(ringStr: string): number[][] {
  return ringStr
    .split(",")
    .map(parseCoordinatePair)
    .filter((pt) => Number.isFinite(pt[0]) && Number.isFinite(pt[1]));
}

export function closeRing(ring: number[][]): number[][] {
  if (ring.length < 2) return ring;
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    return [...ring, [first[0], first[1]]];
  }
  return ring;
}

/**
 * Parses WKT / EWKT POLYGON or MULTIPOLYGON strings into a GeoJSON Polygon coordinate structure.
 */
export function parseWktToPolygon(wkt?: string | null): ParsedWktPolygon | null {
  if (!wkt || typeof wkt !== "string") return null;
  const trimmed = wkt.trim();
  const upper = trimmed.toUpperCase();

  if (upper.includes(";") && upper.indexOf("POLYGON") > upper.indexOf(";")) {
    return parseWktToPolygon(trimmed.slice(trimmed.indexOf(";") + 1));
  }

  if (upper.startsWith("MULTIPOLYGON")) {
    const match = trimmed.match(/MULTIPOLYGON\s*\(\s*(.+)\s*\)/i);
    if (!match) return null;
    const polys = match[1]
      .split(/\)\s*\)\s*,\s*\(\s*\(/)
      .map((polyStr) =>
        polyStr
          .replace(/^\(+|\)+$/g, "")
          .split(/\)\s*,\s*\(/)
          .map((ring) => closeRing(parseRing(ring.replace(/[()]/g, ""))))
          .filter((r) => r.length >= 4)
      )
      .filter((p) => p.length > 0);

    if (polys.length === 0) return null;
    return { type: "Polygon", coordinates: polys[0] };
  }

  if (upper.startsWith("POLYGON")) {
    const match = trimmed.match(/POLYGON\s*\(\s*(.+)\s*\)/i);
    if (!match) return null;
    const rings = match[1]
      .split(/\)\s*,\s*\(/)
      .map((ring) => closeRing(parseRing(ring.replace(/[()]/g, ""))))
      .filter((r) => r.length >= 4);

    if (rings.length === 0) return null;
    return { type: "Polygon", coordinates: rings };
  }

  return null;
}

export function computeAreaSqMeters(wkt?: string | null): number {
  const parsed = parseWktToPolygon(wkt);
  if (!parsed) return 0;
  try {
    const poly = turfPolygon(parsed.coordinates);
    return area(poly);
  } catch {
    return 0;
  }
}

export function computeAreaHectares(wkt?: string | null): number {
  return computeAreaSqMeters(wkt) / 10000;
}

export function buildGeoJsonCollection(
  records: PolygonRecord[]
): FeatureCollection<Polygon> {
  const features: Feature<Polygon>[] = [];
  for (const poly of records) {
    const parsed = parseWktToPolygon(poly.geometry_wkt);
    if (!parsed) continue;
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
        area_hectares: poly.area_hectares ?? computeAreaHectares(poly.geometry_wkt),
        centroid_x: poly.centroid_x ?? null,
        centroid_y: poly.centroid_y ?? null,
      },
      geometry: {
        type: "Polygon",
        coordinates: parsed.coordinates,
      },
    });
  }
  return { type: "FeatureCollection", features };
}

export function computeOverlapSqMeters(
  wktA?: string | null,
  wktB?: string | null
): { overlapSqM: number; intersectionFeature: Feature<Polygon> | null } {
  const parsedA = parseWktToPolygon(wktA);
  const parsedB = parseWktToPolygon(wktB);
  if (!parsedA || !parsedB) {
    return { overlapSqM: 0, intersectionFeature: null };
  }

  try {
    const polyA = turfPolygon([parsedA.coordinates[0]]);
    const polyB = turfPolygon([parsedB.coordinates[0]]);
    const result = intersect(featureCollection([polyA, polyB]));
    if (!result) {
      return { overlapSqM: 0, intersectionFeature: null };
    }
    const overlapSqM = area(result);
    return {
      overlapSqM,
      intersectionFeature:
        result.geometry.type === "Polygon"
          ? (result as Feature<Polygon>)
          : null,
    };
  } catch {
    return { overlapSqM: 0, intersectionFeature: null };
  }
}

function sha256Fallback(bytes: Uint8Array): string {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const len = bytes.length;
  const bitLen = len * 8;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[len] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((val) => val.toString(16).padStart(8, "0"))
    .join("");
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  if (typeof crypto !== "undefined" && crypto.subtle?.digest) {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return sha256Fallback(bytes);
}
