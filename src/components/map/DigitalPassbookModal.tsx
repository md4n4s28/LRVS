"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { CheckCircle, Printer, ShieldCheck, X } from "lucide-react";
import ParcelMiniShape from "@/components/ParcelMiniShape";
import { computeAreaHectares, computeAreaSqMeters, sha256Hex } from "@/lib/wkt";
import type { PolygonRecord } from "@/types/polygon";

export default function DigitalPassbookModal({
  polygon,
  onClose,
}: {
  polygon: PolygonRecord;
  onClose: () => void;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [certHash, setCertHash] = useState<string>("Computing...");

  const areaSqM = polygon.area_sq_m ?? computeAreaSqMeters(polygon.geometry_wkt);
  const areaHa = polygon.area_hectares ?? computeAreaHectares(polygon.geometry_wkt);
  const areaAcres = areaHa * 2.47105;
  // Standard North Indian Pucca Bigha (~2,529.29 sq.m)
  const areaBigha = areaSqM / 2529.29;

  useEffect(() => {
    let active = true;
    const origin =
      typeof window !== "undefined" ? window.location.origin : "https://bhoomi.gov.in";
    const verifyUrl = `${origin}/map-view?parcel=${encodeURIComponent(
      polygon.polygon_id
    )}`;

    QRCode.toDataURL(verifyUrl, {
      width: 140,
      margin: 1,
      color: { dark: "#0c1b33", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});

    const payload = `PASSBOOK_${polygon.polygon_id}_${polygon.bho_id || ""}_${
      polygon.owner_name || ""
    }_${polygon.centroid_x ?? 0}_${polygon.centroid_y ?? 0}`;
    sha256Hex(payload).then((hex) => {
      if (active) setCertHash(hex);
    });

    return () => {
      active = false;
    };
  }, [polygon]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm print:bg-white print:p-0 print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
    >
      <div className="custom-scrollbar relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-[#E5DDD3] bg-white shadow-2xl print:max-h-none print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E5DDD3] bg-[#FAF7F2] px-6 py-4 print:hidden">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo.jpg"
              alt="Portal Logo"
              className="h-7 w-7 rounded object-contain"
            />
            <h2 className="text-base font-bold text-[#1A1A1A]">
              Digital Khatauni / Land Passbook
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex cursor-pointer items-center gap-1.5 rounded-md bg-[#8B4513] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#723814]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close passbook"
              className="cursor-pointer rounded p-1.5 text-stone-500 hover:bg-stone-200/70 hover:text-stone-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Certificate Body */}
        <div className="p-6">
          <div className="overflow-hidden rounded-md border-2 border-[#0E3150] bg-white">
            <div className="grid h-1.5 grid-cols-3">
              <div className="bg-[#D97706]" />
              <div className="bg-white" />
              <div className="bg-[#15803D]" />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5DDD3] bg-[#0E3150] px-6 py-4 text-white">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-md bg-white p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/logo.jpg"
                    alt="Bhoomi Abhilekh Seal"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div>
                  <p className="text-sm font-bold tracking-wide">
                    भूमि अभिलेख | BHOOMI ABHILEKH
                  </p>
                  <p className="text-xs text-slate-200">
                    Digital Khatauni Land Passbook
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="font-mono text-xs font-bold text-amber-300">
                  {polygon.polygon_id}
                </p>
                <p className="text-[11px] text-slate-300">
                  Issued: {new Date().toLocaleDateString("en-IN")}
                </p>
              </div>
            </div>

            <div className="grid gap-6 p-6 md:grid-cols-[1fr_auto]">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  {polygon.ground_truth ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-green-300 bg-green-50 px-3 py-1 text-xs font-bold text-green-700">
                      <CheckCircle className="h-3.5 w-3.5" />
                      Ground Truth Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
                      Verification Pending
                    </span>
                  )}
                  <span className="font-mono text-xs text-gray-500">
                    Bhoomi ID: <strong>{polygon.bho_id || "-"}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-md border border-[#E5DDD3] bg-[#FAF7F2] p-3">
                    <p className="text-[11px] text-stone-500">Recorded Owner</p>
                    <p className="mt-0.5 font-bold text-[#1A1A1A]">
                      {polygon.owner_name || "Not Assigned"}
                    </p>
                  </div>
                  <div className="rounded-md border border-[#E5DDD3] bg-[#FAF7F2] p-3">
                    <p className="text-[11px] text-stone-500">Crop / Classification</p>
                    <p className="mt-0.5 font-bold capitalize text-[#1A1A1A]">
                      {polygon.crop_type || polygon.field_label || "Field"}
                    </p>
                  </div>
                </div>

                <div className="rounded-md border border-[#E5DDD3] bg-[#FAF6F0] p-3.5">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[#8B4513]">
                    Surveyed Area (Multi-Unit Indian Standard)
                  </p>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="rounded bg-white p-2 border border-[#E5DDD3]">
                      <p className="text-xs font-bold tabular-nums text-[#0E3150]">
                        {areaHa > 0 ? areaHa.toFixed(3) : "-"}
                      </p>
                      <p className="text-[10px] text-stone-500">Hectare</p>
                    </div>
                    <div className="rounded bg-white p-2 border border-[#E5DDD3]">
                      <p className="text-xs font-bold tabular-nums text-[#0E3150]">
                        {areaBigha > 0 ? areaBigha.toFixed(2) : "-"}
                      </p>
                      <p className="text-[10px] text-stone-500">Bigha (Std)</p>
                    </div>
                    <div className="rounded bg-white p-2 border border-[#E5DDD3]">
                      <p className="text-xs font-bold tabular-nums text-[#0E3150]">
                        {areaAcres > 0 ? areaAcres.toFixed(2) : "-"}
                      </p>
                      <p className="text-[10px] text-stone-500">Acres</p>
                    </div>
                    <div className="rounded bg-white p-2 border border-[#E5DDD3]">
                      <p className="text-xs font-bold tabular-nums text-[#0E3150]">
                        {areaSqM > 0 ? Math.round(areaSqM).toLocaleString() : "-"}
                      </p>
                      <p className="text-[10px] text-stone-500">Sq. m</p>
                    </div>
                  </div>
                </div>

                <div className="text-xs text-gray-600 font-mono">
                  Centroid GPS: {polygon.centroid_y?.toFixed(6) ?? "-"},{" "}
                  {polygon.centroid_x?.toFixed(6) ?? "-"}
                </div>
              </div>

              {/* Right Side: Parcel Geometry Silhouette + QR */}
              <div className="flex flex-row md:flex-col items-center justify-around gap-4 border-t md:border-t-0 md:border-l border-gray-100 pt-4 md:pt-0 md:pl-6">
                <div className="text-center">
                  <ParcelMiniShape
                    wkt={polygon.geometry_wkt}
                    verified={Boolean(polygon.ground_truth)}
                    size={112}
                    className="mx-auto"
                  />
                  <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                    Parcel Geometry
                  </p>
                </div>

                <div className="text-center">
                  {qrDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={qrDataUrl}
                      alt="Verify parcel QR code"
                      className="mx-auto h-28 w-28 rounded-xl border border-gray-200 p-1"
                    />
                  ) : (
                    <div className="h-28 w-28 rounded-xl border border-gray-200 bg-gray-50" />
                  )}
                  <p className="mt-1 text-[10px] font-semibold text-gray-500">
                    Scan to Verify on Map
                  </p>
                </div>
              </div>
            </div>

            <div className="border-t border-gray-200 bg-gray-50 px-6 py-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-bold text-green-700">
                <ShieldCheck className="h-4 w-4" />
                Cryptographic Verification Digest (SHA-256)
              </p>
              <p className="mt-1 break-all font-mono text-[10px] text-gray-600">
                {certHash}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
