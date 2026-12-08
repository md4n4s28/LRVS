"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  Clock,
  FileBadge2,
  FileCheck2,
  FileSearch,
  Globe,
  Layers,
  LocateFixed,
  MapPinned,
  Scale,
  Sprout,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import CropAdvisorySection from "@/components/CropAdvisorySection";
import SearchBar, { type SearchFieldType } from "@/components/SearchBar";
import DigitalPassbookModal from "@/components/map/DigitalPassbookModal";
import {
  fetchPolygonsPage,
  fetchPortalStats,
  type PortalStats,
} from "@/lib/supabase";
import type { PolygonRecord } from "@/types/polygon";

export default function HomePage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [polygons, setPolygons] = useState<PolygonRecord[]>([]);
  const [portalStats, setPortalStats] = useState<PortalStats | null>(null);
  const [passbookTarget, setPassbookTarget] = useState<PolygonRecord | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      fetchPolygonsPage({ limit: 5, offset: 0, includeGeometry: true }),
      fetchPortalStats(),
    ]).then(([pageOutcome, statsOutcome]) => {
      if (!active) return;
      if (pageOutcome.status === "fulfilled") {
        setPolygons(pageOutcome.value.data);
      }
      if (statsOutcome.status === "fulfilled") {
        setPortalStats(statsOutcome.value);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  const totalCount = portalStats?.totalCount ?? polygons.length;
  const sampleVerifiedParcel = useMemo(
    () => polygons.find((p) => p.ground_truth === true) ?? polygons[0] ?? null,
    [polygons]
  );

  const handleSearch = (type: SearchFieldType, query: string) => {
    const params = new URLSearchParams();
    if (query) {
      params.set("field", type);
      params.set("q", query);
    }
    router.push(
      `/land-records${params.toString() ? `?${params.toString()}` : ""}`
    );
  };

  // Apuni Sarkar-inspired 5 horizontal quick-access service cards
  const quickServices = [
    {
      href: "/map-view",
      icon: MapPinned,
      title: t("svcMapTitle"),
      subtitle: t("svcMapSub"),
    },
    {
      href: "/land-records",
      icon: FileSearch,
      title: t("svcRecordsTitle"),
      subtitle: t("svcRecordsSub"),
    },
    {
      onClick: () =>
        sampleVerifiedParcel
          ? setPassbookTarget(sampleVerifiedParcel)
          : router.push("/land-records"),
      icon: FileBadge2,
      title: t("svcPassbookTitle"),
      subtitle: t("svcPassbookSub"),
    },
    {
      href: "/map-view?dispute=true",
      icon: Scale,
      title: t("svcDisputeTitle"),
      subtitle: t("svcDisputeSub"),
    },
    {
      href: "/map-view?gps=true",
      icon: LocateFixed,
      title: t("svcGpsTitle"),
      subtitle: t("svcGpsSub"),
    },
  ];

  const portalHighlights = [
    {
      icon: Layers,
      title: t("p1Title"),
      description: t("p1Desc"),
    },
    {
      icon: FileCheck2,
      title: t("p2Title"),
      description: t("p2Desc"),
    },
    {
      icon: Clock,
      title: t("p3Title"),
      description: t("p3Desc"),
    },
    {
      icon: Globe,
      title: t("p4Title"),
      description: t("p4Desc"),
    },
  ];

  const faqs = [
    { q: t("faq1Q"), a: t("faq1A") },
    { q: t("faq2Q"), a: t("faq2A") },
    { q: t("faq3Q"), a: t("faq3A") },
    { q: t("faq4Q"), a: t("faq4A") },
  ];

  return (
    <div id="main-content" className="min-h-screen bg-[#FAF7F2] text-stone-900">
      {/* Section 1: Full-Width, Full-Height Uncropped Drone Field Scan Hero */}
      <section className="relative overflow-hidden rounded-b-[28px] border-b border-[#E5DDD3] bg-[#FBF7F2] shadow-xs lg:rounded-b-[40px]">
        {/* Mobile & tablet backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 bg-cover bg-center opacity-55 sm:opacity-70 lg:hidden"
          style={{ backgroundImage: "url('/images/hero-drone.jpg')" }}
        />

        {/* Desktop full 16:9 uncropped image so rotors, sky, sunset & mapped grid stay 100% visible */}
        <Image
          src="/images/hero-drone.jpg"
          alt=""
          width={1024}
          height={576}
          unoptimized
          priority
          aria-hidden="true"
          className="pointer-events-none relative z-0 hidden h-auto w-full select-none lg:block"
        />

        {/* Soft left readability feathering without covering drone rotors or green mapped grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-[#FBF7F2]/88 via-[#FBF7F2]/58 via-34% to-transparent"
        />

        <div className="relative z-20 flex items-center lg:absolute lg:inset-0">
          <div className="mx-auto w-full max-w-[1440px] px-5 pb-20 pt-10 sm:px-8 sm:pb-24 lg:px-12 lg:pb-16 lg:pt-6">
            <div className="max-w-[600px]">
              <h1 className="text-5xl font-black leading-[0.95] tracking-tight text-[#1A1A1A] drop-shadow-[0_2px_14px_rgba(251,247,242,0.95)] sm:text-6xl lg:text-[92px] xl:text-[102px]">
                {t("heroTitle")
                  .split(" ")
                  .map((word) => (
                    <span key={word} className="block">
                      {word}
                    </span>
                  ))}
              </h1>
              <p className="mt-3.5 max-w-[550px] text-lg font-semibold leading-snug text-[#5E2808] drop-shadow-[0_1px_12px_rgba(251,247,242,0.95)] sm:text-[21px] lg:text-[22px]">
                {t("heroSubtitle")}
              </p>

              {/* Balanced Single-Row Functional Highlights */}
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13.5px] font-semibold text-stone-800 drop-shadow-[0_1px_8px_rgba(251,247,242,0.88)] sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <MapPinned className="h-4 w-4 text-[#8B4513]" strokeWidth={1.9} />
                  {t("trustVerified")}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <FileSearch className="h-4 w-4 text-[#8B4513]" strokeWidth={1.9} />
                  {t("trustRealtime")}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Sprout className="h-4 w-4 text-[#8B4513]" strokeWidth={1.9} />
                  {t("trustPublic")}
                </span>
              </div>

              {/* Search Input */}
              <div className="mt-5">
                <SearchBar
                  onSearch={handleSearch}
                  placeholder={t("searchPlaceholder")}
                  searchLabel={t("searchBtn")}
                />
              </div>

              {/* Primary & Secondary Portal Actions */}
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Link
                  href="/map-view"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#8B4513] px-5 py-2.5 text-sm font-semibold text-white no-underline shadow-sm transition-colors hover:bg-[#723814]"
                >
                  <MapPinned className="h-4 w-4" strokeWidth={1.85} />
                  {t("openGisMapBtn")}
                </Link>
                <Link
                  href="/land-records"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#C9B9A6] bg-[#F5EDE3]/95 px-5 py-2.5 text-sm font-semibold text-[#723814] no-underline shadow-xs transition-colors hover:bg-[#EDE0D1]"
                >
                  {t("exploreLandRecordsBtn")}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Apuni Sarkar Style Horizontal Curved Quick-Action Cards */}
      <section className="relative z-30 -mt-10 mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {quickServices.map((item) => {
            const Icon = item.icon;
            const inner = (
              <div className="group flex h-full min-h-[138px] flex-col justify-between rounded-2xl border border-[#E6DDD1] bg-white p-5 text-left shadow-[0_8px_24px_-12px_rgba(14,49,80,0.14)] transition-all hover:-translate-y-0.5 hover:border-[#8B4513]/55 hover:shadow-md">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#EDE3D6] bg-[#FBF5EE] text-[#8B4513] transition-colors group-hover:bg-[#8B4513] group-hover:text-white">
                    <Icon className="h-5 w-5" strokeWidth={1.7} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold leading-snug text-[#1A1A1A]">
                      {item.title}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-stone-500">
                      {item.subtitle}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex justify-end">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E6DDD1] bg-[#FAF7F2] text-[#8B4513] transition-colors group-hover:border-[#8B4513] group-hover:bg-[#8B4513] group-hover:text-white">
                    <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
                  </span>
                </div>
              </div>
            );

            if (item.href) {
              return (
                <Link key={item.title} href={item.href} className="no-underline">
                  {inner}
                </Link>
              );
            }

            return (
              <button
                key={item.title}
                type="button"
                onClick={item.onClick}
                className="cursor-pointer text-left"
              >
                {inner}
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 2B: Farmer Location & Season Crop Recommendations */}
      <CropAdvisorySection />

      {/* Section 3: Key Portal Features Band */}
      <section className="mt-10 border-y border-[#E5DDD3] bg-white py-10">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
          <div className="mb-6 flex flex-col gap-1 border-b border-[#EFE8DF] pb-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#1A1A1A]">
                {t("pillarsHeading")}
              </h2>
              <p className="text-xs text-stone-600">{t("pillarsSub")}</p>
            </div>
            {totalCount > 0 && (
              <span className="text-xs font-semibold text-[#8B4513]">
                {totalCount.toLocaleString()} {t("registeredParcelsSuffix")}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {portalHighlights.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#E5DDD3] bg-[#FAF7F2]/60 p-5"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5DDD3] bg-white text-[#8B4513]">
                    <Icon className="h-5 w-5" strokeWidth={1.65} />
                  </div>
                  <h3 className="mt-3.5 text-sm font-bold text-[#1A1A1A]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 4: Citizen Frequently Asked Questions */}
      <section className="bg-[#FAF7F2] py-10">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
          <div className="mb-5 border-b border-[#E5DDD3] pb-3">
            <h2 className="text-lg font-bold text-[#1A1A1A]">
              {t("faqHeading")}
            </h2>
            <p className="text-xs text-stone-600">{t("faqSub")}</p>
          </div>

          <div className="divide-y divide-[#E5DDD3] overflow-hidden rounded-2xl border border-[#E5DDD3] bg-white">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#FAF6F0]"
                  >
                    <span className="text-sm font-semibold text-[#1A1A1A]">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#8B4513] transition-transform ${isOpen ? "rotate-180" : ""
                        }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-[#EFE8DF] bg-[#FCFBF9] px-5 py-3.5 text-xs leading-relaxed text-stone-700 sm:text-sm">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {passbookTarget && (
        <DigitalPassbookModal
          polygon={passbookTarget}
          onClose={() => setPassbookTarget(null)}
        />
      )}
    </div>
  );
}
