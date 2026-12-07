"use client";

import React, { useState } from "react";
import Link from "next/link";

interface StackStage {
  id: string;
  step: string;
  title: string;
  layer: string;
  spec: string;
  detail: string;
  artifact: string;
}

const STACK_STAGES: StackStage[] = [
  {
    id: "client",
    step: "01",
    title: "Client & GIS UI",
    layer: "Browser",
    spec: "Next.js 16 • Mapbox / Google • Turf.js",
    detail:
      "Renders parcel polygons in viewport bounding boxes, computes exact overlap in-browser with Turf.js, and signs passbooks via Web Crypto SHA-256.",
    artifact: "src/app/map-view/page.tsx",
  },
  {
    id: "edge",
    step: "02",
    title: "Anycast Edge CDN",
    layer: "Vercel Edge (bom1)",
    spec: "s-maxage=30–300 • SWR",
    detail:
      "Terminates HTTP/2 & HTTP/3 at edge POPs and serves cached GET responses (/api/stats, /api/polygons, /api/weather) without touching origin compute.",
    artifact: "vercel.json",
  },
  {
    id: "proxy",
    step: "03",
    title: "L7 Edge Proxy",
    layer: "Middleware",
    spec: "600 req/m Read • 300 req/m Chat",
    detail:
      "Inspects client IP per minute on /api/*, attaches X-Edge-Region and X-RateLimit-* observability headers, and sheds excess bursts with HTTP 429.",
    artifact: "src/proxy.ts",
  },
  {
    id: "api",
    step: "04",
    title: "Route Cache & RAG",
    layer: "Serverless",
    spec: "Singleflight Coalescing • Spatial bbox",
    detail:
      "Deduplicates concurrent identical requests in-flight, caches hot viewport queries for 30–60s, and runs weighted field scoring across records.",
    artifact: "src/app/api/polygons/route.ts",
  },
  {
    id: "data",
    step: "05",
    title: "PostGIS Replica Pool",
    layer: "Database",
    spec: "Round-Robin • Circuit Breaker",
    detail:
      "Balances Supabase REST reads across primary + optional read replicas, trips failing nodes after 3 errors (20s cooldown), and leverages GIST + trigram indexes.",
    artifact: "src/lib/supabaseServer.ts",
  },
];

export default function StackDiagram() {
  const [selectedId, setSelectedId] = useState<string>("edge");
  const active =
    STACK_STAGES.find((stage) => stage.id === selectedId) ?? STACK_STAGES[0];

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            System Architecture &amp; Request Flow
          </h2>
          <p className="text-xs text-slate-500">
            Select any layer to inspect routing, caching, and fault-tolerance configuration.
          </p>
        </div>
        <Link
          href="/api/health"
          target="_blank"
          className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-700 no-underline transition-colors hover:border-slate-300 hover:bg-slate-100"
        >
          GET /api/health
        </Link>
      </div>

      {/* Orthogonal 5-stage architectural schematic */}
      <div className="overflow-x-auto px-5 py-5">
        <div className="flex min-w-[720px] items-stretch gap-0">
          {STACK_STAGES.map((stage, idx) => {
            const isSelected = stage.id === selectedId;
            return (
              <React.Fragment key={stage.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(stage.id)}
                  className={`flex-1 rounded-md border p-3.5 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "border-[#0F2942] bg-slate-50 ring-1 ring-[#0F2942]"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-slate-400">
                      {stage.step}
                    </span>
                    <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {stage.layer}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-slate-900">
                    {stage.title}
                  </p>
                  <p className="mt-1 font-mono text-[10px] leading-relaxed text-slate-500">
                    {stage.spec}
                  </p>
                </button>

                {idx < STACK_STAGES.length - 1 && (
                  <div
                    className="flex w-7 shrink-0 items-center justify-center text-slate-400"
                    aria-hidden="true"
                  >
                    <svg
                      width="24"
                      height="16"
                      viewBox="0 0 24 16"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <line
                        x1="2"
                        y1="8"
                        x2="18"
                        y2="8"
                        stroke="currentColor"
                        strokeWidth="1.5"
                      />
                      <polyline
                        points="14,4 19,8 14,12"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        fill="none"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Specification footer for selected stage */}
      <div className="flex flex-col gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
        <p className="text-slate-700 leading-relaxed">
          <span className="font-semibold text-slate-900">
            {active.step}. {active.title}:
          </span>{" "}
          {active.detail}
        </p>
        <span className="shrink-0 font-mono text-[11px] text-slate-500">
          {active.artifact}
        </span>
      </div>
    </div>
  );
}
