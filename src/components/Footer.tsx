"use client";

import React, { useState, useCallback } from "react";
import Link from "next/link";
import { Activity, Mail, Phone, RefreshCw, Server, ShieldCheck, X } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

interface HealthNode {
  host: string;
  role: string;
  circuitState: string;
  totalRequests: number;
  totalFailures: number;
  lastLatencyMs: number | null;
}

interface HealthTelemetry {
  status: string;
  platform: string;
  region: string;
  uptimeSeconds: number;
  loadBalancing: {
    ingress: string;
    upstream: string;
    nodes: HealthNode[];
  };
  caching: Record<string, string>;
  rateLimiting: Record<string, string>;
  timestamp: string;
}

const PORTAL_DOCS: Record<string, { title: string; body: string }> = {
  about: {
    title: "About the Portal",
    body: "Bhoomi Abhilekh Verification System is a geospatial land record platform built to visualize field boundaries from PostGIS/Supabase, verify ground-truth status, compute boundary overlap for dispute resolution, and answer farmer queries using weighted RAG search.",
  },
  guide: {
    title: "User Guide",
    body: "1. Use the Home search bar or Land Records page to search polygons by ID, Bhoomi ID, owner name, or crop.\n2. Open Map View to inspect 3D satellite parcel boundaries, SHA-256 verification signatures, live weather, and AI Satellite Scan simulations.\n3. Activate Conflict Resolution mode and select two adjacent parcels to measure overlap and print an official report.",
  },
  accessibility: {
    title: "Accessibility Statement",
    body: "This portal follows high-contrast typography, keyboard navigation, ARIA landmarks, and bilingual English/Hindi (EN / हि) switching for inclusive citizen access.",
  },
  terms: {
    title: "Terms of Service",
    body: "Polygon boundaries, confidence scores, and environmental readings displayed in this portal are provided for verification assistance and demonstration under the Digital India land governance initiative.",
  },
};

export default function Footer() {
  const { t } = useLanguage();
  const [modalKey, setModalKey] = useState<string | null>(null);
  const [telemetryOpen, setTelemetryOpen] = useState(false);
  const [telemetry, setTelemetry] = useState<HealthTelemetry | null>(null);
  const [telemetryLoading, setTelemetryLoading] = useState(false);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);

  const loadTelemetry = useCallback(async () => {
    setTelemetryLoading(true);
    setTelemetryError(null);
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as HealthTelemetry;
      setTelemetry(data);
    } catch (err) {
      setTelemetryError(err instanceof Error ? err.message : "Failed to load telemetry");
    } finally {
      setTelemetryLoading(false);
    }
  }, []);

  const openTelemetryModal = () => {
    setTelemetryOpen(true);
    void loadTelemetry();
  };

  const activeDoc = modalKey ? PORTAL_DOCS[modalKey] : null;

  return (
    <>
      <footer className="border-t border-[#E5DDD3] bg-[#0E3150] text-slate-200 print:hidden">
        <div className="grid h-[3px] grid-cols-3">
          <div className="bg-[#D97706]" />
          <div className="bg-white/90" />
          <div className="bg-[#15803D]" />
        </div>
        <div className="mx-auto max-w-[1440px] px-5 py-11 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/logo.jpg"
                    alt="Bhoomi Abhilekh Logo"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div>
                  <p className="text-sm font-bold tracking-wide text-white">
                    BHOOMI ABHILEKH
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-amber-300">
                    भूमि अभिलेख
                  </p>
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-300">
                {t("footerTagline")}
              </p>
            </div>

            <div>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-amber-300">
                {t("footerNavTitle")}
              </h3>
              <ul className="space-y-2 text-xs">
                <li>
                  <Link href="/" className="text-slate-300 hover:text-white no-underline">
                    {t("footerHomePortal")}
                  </Link>
                </li>
                <li>
                  <Link href="/land-records" className="text-slate-300 hover:text-white no-underline">
                    {t("footerRecordsDir")}
                  </Link>
                </li>
                <li>
                  <Link href="/map-view" className="text-slate-300 hover:text-white no-underline">
                    {t("footerSatMap")}
                  </Link>
                </li>
                <li>
                  <Link href="/map-view?dispute=true" className="text-slate-300 hover:text-white no-underline">
                    {t("footerOverlap")}
                  </Link>
                </li>
                <li>
                  <Link href="/map-view?gps=true" className="text-slate-300 hover:text-white no-underline">
                    {t("footerGpsMatcher")}
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-amber-300">
                {t("footerQuickLinks")}
              </h3>
              <ul className="space-y-2 text-xs">
                {[
                  { key: "about", label: t("linkAbout") },
                  { key: "guide", label: t("linkGuide") },
                  { key: "accessibility", label: t("linkAccessibility") },
                  { key: "terms", label: t("linkTerms") },
                ].map((item) => (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={() => setModalKey(item.key)}
                      className="text-left text-slate-300 hover:text-white transition-colors cursor-pointer"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-amber-300">
                {t("footerContact")}
              </h3>
              <ul className="space-y-2 text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-amber-300" />
                  <span>{t("helplineLabel")}</span>
                </li>
                <li className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-amber-300" />
                  <span>support@landrecords.gov.in</span>
                </li>
                <li>{t("hoursLabel")}</li>
              </ul>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={openTelemetryModal}
                  className="inline-flex cursor-pointer items-center gap-2 rounded border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20"
                >
                  <Activity className="h-3.5 w-3.5 text-amber-300" />
                  {t("telemetryBtn")}
                </button>
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-white/15 pt-6 text-xs text-slate-300 sm:flex-row">
            <p>{t("copyrightLine")}</p>
            <p className="text-slate-400">{t("gigwBadgeLine")}</p>
          </div>
        </div>
      </footer>

      {activeDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-base font-bold text-gray-900">{activeDoc.title}</h3>
              <button
                type="button"
                onClick={() => setModalKey(null)}
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-gray-600">
              {activeDoc.body}
            </p>
            <button
              type="button"
              onClick={() => setModalKey(null)}
              className="mt-5 w-full rounded-md bg-[#8B4513] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#723814] cursor-pointer"
            >
              {t("close")}
            </button>
          </div>
        </div>
      )}

      {telemetryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Live System & Scalability Telemetry"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <Activity className="h-5 w-5 text-emerald-600" />
                <h3 className="text-base font-bold text-gray-900">
                  Live System &amp; Load-Balancer Telemetry
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void loadTelemetry()}
                  disabled={telemetryLoading}
                  className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
                  aria-label="Refresh telemetry"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${telemetryLoading ? "animate-spin" : ""}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => setTelemetryOpen(false)}
                  className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 cursor-pointer"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {telemetryError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                Could not reach <code>/api/health</code>: {telemetryError}
              </div>
            )}

            {telemetry && (
              <div className="mt-4 space-y-4 text-xs text-gray-700">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                    <div className="text-[11px] text-gray-500">Status</div>
                    <div className="mt-0.5 font-bold uppercase text-emerald-600">
                      {telemetry.status}
                    </div>
                  </div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                    <div className="text-[11px] text-gray-500">Edge Region</div>
                    <div className="mt-0.5 font-semibold text-gray-900">{telemetry.region}</div>
                  </div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                    <div className="text-[11px] text-gray-500">Runtime</div>
                    <div className="mt-0.5 font-semibold text-gray-900 truncate" title={telemetry.platform}>
                      {telemetry.platform}
                    </div>
                  </div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                    <div className="text-[11px] text-gray-500">Uptime</div>
                    <div className="mt-0.5 font-semibold text-gray-900">
                      {telemetry.uptimeSeconds}s
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-gray-100 bg-gray-50 p-3.5">
                  <div className="mb-2 flex items-center gap-1.5 font-semibold text-gray-900">
                    <Server className="h-4 w-4 text-navy-700" />
                    Load Balancing &amp; Circuit-Breaker Pool
                  </div>
                  <p className="text-[11px] text-gray-600">
                    <span className="font-medium text-gray-800">Ingress:</span>{" "}
                    {telemetry.loadBalancing.ingress}
                  </p>
                  <p className="mt-1 text-[11px] text-gray-600">
                    <span className="font-medium text-gray-800">Upstream:</span>{" "}
                    {telemetry.loadBalancing.upstream}
                  </p>

                  {telemetry.loadBalancing.nodes.length > 0 && (
                    <div className="mt-2.5 space-y-1.5">
                      {telemetry.loadBalancing.nodes.map((node, idx) => (
                        <div
                          key={`${node.host}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-2.5 py-2"
                        >
                          <div>
                            <span className="font-mono font-semibold text-gray-900">
                              {node.host}
                            </span>{" "}
                            <span className="rounded bg-navy-50 px-1.5 py-0.5 text-[10px] font-medium text-navy-700">
                              {node.role}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px]">
                            <span
                              className={`rounded-full px-2 py-0.5 font-semibold ${
                                node.circuitState.toLowerCase() === "closed"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-amber-50 text-amber-700"
                              }`}
                            >
                              circuit: {node.circuitState}
                            </span>
                            <span className="text-gray-500">
                              {node.totalRequests} req / {node.totalFailures} err
                              {node.lastLatencyMs !== null ? ` • ${node.lastLatencyMs}ms` : ""}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3.5">
                    <div className="mb-1.5 font-semibold text-gray-900">Edge &amp; SWR Caching</div>
                    <ul className="space-y-1 text-[11px] text-gray-600">
                      {Object.entries(telemetry.caching).map(([k, v]) => (
                        <li key={k}>
                          <span className="font-mono text-gray-800">{k}:</span> {v}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3.5">
                    <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-gray-900">
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                      L7 Proxy Rate Limiting
                    </div>
                    <ul className="space-y-1 text-[11px] text-gray-600">
                      {Object.entries(telemetry.rateLimiting).map(([k, v]) => (
                        <li key={k}>
                          <span className="font-mono text-gray-800">{k}:</span> {v}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setTelemetryOpen(false)}
              className="mt-5 w-full rounded-md bg-[#8B4513] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#723814] cursor-pointer"
            >
              {t("close")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
