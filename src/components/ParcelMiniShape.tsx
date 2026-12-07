"use client";

import React, { useMemo } from "react";
import { parseWktToPolygon } from "@/lib/wkt";

export default function ParcelMiniShape({
  wkt,
  verified = false,
  size = 40,
  className = "",
}: {
  wkt?: string | null;
  verified?: boolean;
  size?: number;
  className?: string;
}) {
  const pathData = useMemo(() => {
    const parsed = parseWktToPolygon(wkt);
    if (!parsed || parsed.coordinates.length === 0) return null;
    const ring = parsed.coordinates[0];
    if (ring.length < 3) return null;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of ring) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    const spanX = maxX - minX || 1e-6;
    const spanY = maxY - minY || 1e-6;
    const pad = 4;
    const inner = size - pad * 2;
    const scale = Math.min(inner / spanX, inner / spanY);
    const offsetX = (size - spanX * scale) / 2;
    const offsetY = (size - spanY * scale) / 2;

    const pts = ring.map(([x, y]) => {
      const px = offsetX + (x - minX) * scale;
      // Flip Y so north is up
      const py = size - (offsetY + (y - minY) * scale);
      return `${px.toFixed(1)},${py.toFixed(1)}`;
    });

    return `M ${pts.join(" L ")} Z`;
  }, [wkt, size]);

  if (!pathData) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`flex shrink-0 items-center justify-center rounded-lg border border-dashed border-gray-200 bg-gray-50 text-[9px] text-gray-400 ${className}`}
      >
        N/A
      </div>
    );
  }

  const stroke = verified ? "#ca8a04" : "#1a3a5c";
  const fill = verified ? "rgba(250, 204, 21, 0.25)" : "rgba(46, 90, 136, 0.16)";

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden="true"
      className={`shrink-0 rounded-lg border border-gray-200 bg-gray-50/80 ${className}`}
    >
      <path
        d={pathData}
        fill={fill}
        stroke={stroke}
        strokeWidth={1.75}
        strokeLinejoin="round"
      />
    </svg>
  );
}
