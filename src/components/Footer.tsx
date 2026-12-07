"use client";

import React, { useState } from "react";
import { Landmark, X } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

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

  const activeDoc = modalKey ? PORTAL_DOCS[modalKey] : null;

  return (
    <>
      <footer className="border-t border-navy-800 bg-navy-900 text-navy-200 print:hidden">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            <div>
              <div className="flex items-center gap-2.5 mb-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10">
                  <Landmark className="h-4 w-4 text-gov-green-400" />
                </div>
                <span className="text-sm font-bold text-white">
                  भूमि अभिलेख सत्यापन प्रणाली
                </span>
              </div>
              <p className="text-xs leading-relaxed text-navy-300">
                {t("footerTagline")}
              </p>
            </div>

            <div>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-navy-400">
                {t("footerQuickLinks")}
              </h3>
              <ul className="space-y-2 text-sm">
                {[
                  { key: "about", label: "About the Portal" },
                  { key: "guide", label: "User Guide" },
                  { key: "accessibility", label: "Accessibility Statement" },
                  { key: "terms", label: "Terms of Service" },
                ].map((item) => (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={() => setModalKey(item.key)}
                      className="text-left text-navy-300 hover:text-white transition-colors cursor-pointer"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-navy-400">
                {t("footerContact")}
              </h3>
              <ul className="space-y-2 text-sm text-navy-300">
                <li>Helpline: 1800-XXX-XXXX (Toll Free)</li>
                <li>Email: support@landrecords.gov.in</li>
                <li>Working Hours: Mon–Sat, 9:00 AM — 6:00 PM</li>
              </ul>
            </div>
          </div>

          <div className="mt-8 border-t border-white/10 pt-6 text-center">
            <p className="text-xs text-navy-400">
              © 2026 Government of India — Department of Land Resources. All rights
              reserved. | Built under Smart India Hackathon 2026
            </p>
            <p className="mt-1 text-xs text-navy-500">
              This is a prototype application. Data shown is fetched live from Supabase.
            </p>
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
              className="mt-5 w-full rounded-xl bg-navy-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-800 cursor-pointer"
            >
              {t("close")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
