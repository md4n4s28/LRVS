"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle, Printer, Scale, X } from "lucide-react";
import { computeOverlapSqMeters, sha256Hex } from "@/lib/wkt";
import type { PolygonRecord } from "@/types/polygon";

export default function ConflictReportModal({
  polygonA,
  polygonB,
  onClose,
}: {
  polygonA: PolygonRecord;
  polygonB: PolygonRecord;
  onClose: () => void;
}) {
  const [evidenceHash, setEvidenceHash] = useState<string>("");

  const overlapSqM = useMemo(() => {
    return computeOverlapSqMeters(
      polygonA.geometry_wkt,
      polygonB.geometry_wkt
    ).overlapSqM;
  }, [polygonA.geometry_wkt, polygonB.geometry_wkt]);

  useEffect(() => {
    const payload = `CONFLICT_${polygonA.polygon_id}_${polygonB.polygon_id}_${Date.now()}`;
    sha256Hex(payload).then(setEvidenceHash);
  }, [polygonA.polygon_id, polygonB.polygon_id]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm print:bg-white print:p-0 print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl custom-scrollbar print:max-h-none print:max-w-none print:rounded-none print:shadow-none">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-100 bg-white px-6 py-4 print:hidden">
          <div className="flex items-center gap-2">
            <Scale className="h-5 w-5 text-red-500" />
            <h2 className="text-lg font-bold text-gray-900">
              Official Conflict Report
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-2 rounded-lg bg-gray-100 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-200 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Print PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close report"
              className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-6">
          <div className="mb-6 hidden border-b-2 border-gray-800 pb-4 print:block">
            <div className="flex items-end justify-between">
              <div>
                <h1 className="text-2xl font-black uppercase tracking-wider text-gray-900">
                  Bhoomi Sahayak
                </h1>
                <p className="text-sm font-semibold text-gray-500">
                  Official Land Boundary Conflict Report
                </p>
              </div>
              <div className="text-right text-xs text-gray-500">
                <p>Generated: {new Date().toLocaleString()}</p>
                <p>Ref Hash: {evidenceHash.substring(0, 16)}...</p>
              </div>
            </div>
          </div>

          {overlapSqM !== null && overlapSqM > 0 ? (
            <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <h3 className="font-bold text-red-900">
                    Boundary Overlap Detected
                  </h3>
                  <p className="mt-1 text-sm text-red-800">
                    Mathematical intersection indicates an overlap of{" "}
                    <strong>{overlapSqM.toFixed(2)} square meters</strong>{" "}
                    between the selected parcels. This indicates an encroachment
                    or surveying boundary conflict.
                  </p>
                </div>
              </div>
            </div>
          ) : overlapSqM === 0 ? (
            <div className="mb-6 rounded-xl border border-green-200 bg-green-50 p-4">
              <div className="flex items-start gap-3">
                <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />
                <div>
                  <h3 className="font-bold text-green-900">No Overlap Detected</h3>
                  <p className="mt-1 text-sm text-green-800">
                    Geometric analysis confirms zero overlap between these two
                    polygons. The parcel boundaries are mathematically clean.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="mb-6 text-center text-sm text-gray-500">
              Computing mathematical overlap...
            </div>
          )}

          <div className="grid gap-5 md:grid-cols-2">
            {[
              { title: "Party A (Polygon 1)", p: polygonA },
              { title: "Party B (Polygon 2)", p: polygonB },
            ].map(({ title, p }) => (
              <div key={p.polygon_id} className="rounded-xl border border-gray-200 p-4">
                <h4 className="mb-3 border-b border-gray-100 pb-2 text-xs font-bold uppercase tracking-wider text-gray-500">
                  {title}
                </h4>
                <dl className="space-y-2 text-sm">
                  <div>
                    <dt className="text-xs text-gray-500">Polygon ID / Khasra</dt>
                    <dd className="font-mono font-semibold text-gray-900">
                      {p.polygon_id}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Bhoomi ID</dt>
                    <dd className="font-mono text-xs font-medium text-gray-800">
                      {p.bho_id || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Owner Name</dt>
                    <dd className="font-semibold text-gray-900">
                      {p.owner_name || "Unassigned"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Crop Type</dt>
                    <dd className="font-medium text-gray-900 capitalize">
                      {p.crop_type || "Unknown"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Ground Truth Status</dt>
                    <dd className="font-medium">
                      {p.ground_truth ? (
                        <span className="text-green-600">Verified</span>
                      ) : (
                        <span className="text-amber-600">Pending</span>
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-xl border border-gray-200 bg-gray-50 p-4">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">
              Cryptographic Evidence Hash (SHA-256)
            </h4>
            <p className="break-all font-mono text-xs text-gray-700">
              {evidenceHash || "Generating..."}
            </p>
            <p className="mt-2 text-[10px] text-gray-400">
              Digital fingerprint of this conflict check at generation timestamp for
              auditability.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
