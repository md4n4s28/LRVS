"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Globe, Menu, X } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

/**
 * Official Bhoomi Abhilekh agricultural wheat & contoured field emblem.
 */
function PortalEmblem() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/images/logo.jpg"
      alt="Bhoomi Abhilekh Portal Logo"
      width={44}
      height={44}
      className="h-11 w-11 shrink-0 rounded-md object-contain mix-blend-multiply"
    />
  );
}

export default function Header() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fontScale, setFontScale] = useState<"sm" | "md" | "lg">("md");
  const { locale, toggleLocale, t } = useLanguage();

  useEffect(() => {
    const px = fontScale === "sm" ? "14px" : fontScale === "lg" ? "17.5px" : "16px";
    document.documentElement.style.fontSize = px;
  }, [fontScale]);

  const navItems = [
    { href: "/", label: t("navHome") },
    { href: "/land-records", label: t("navRecords") },
    { href: "/map-view", label: t("navMap") },
  ];

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-[#E5DDD3] print:hidden">
      {/* Subtle 3px Indian tricolor accent rule */}
      <div className="grid h-[3px] grid-cols-3">
        <div className="bg-[#D97706]" />
        <div className="bg-white" />
        <div className="bg-[#15803D]" />
      </div>

      {/* GIGW Accessibility & Utility Top Strip */}
      <div className="bg-[#0E3150] text-slate-100">
        <div className="mx-auto flex min-h-8 max-w-[1440px] flex-wrap items-center justify-between gap-2 px-5 py-1 text-[11px] sm:px-8 lg:px-12">
          <span className="font-medium tracking-wide">
            {t("govDeptBar")}
          </span>

          <div className="flex items-center gap-3">
            <a
              href="#main-content"
              className="hidden sm:inline text-slate-300 hover:text-white no-underline"
            >
              {t("skipToMain")}
            </a>
            <span className="hidden sm:inline text-slate-500" aria-hidden="true">|</span>

            <div className="flex items-center gap-1" role="group" aria-label="Text size">
              {(
                [
                  { id: "sm", label: "A-", title: "Decrease text size" },
                  { id: "md", label: "A", title: "Default text size" },
                  { id: "lg", label: "A+", title: "Increase text size" },
                ] as const
              ).map((ctrl) => (
                <button
                  key={ctrl.id}
                  type="button"
                  onClick={() => setFontScale(ctrl.id)}
                  title={ctrl.title}
                  className={`cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${
                    fontScale === ctrl.id
                      ? "bg-white text-[#0E3150]"
                      : "text-slate-200 hover:bg-white/15"
                  }`}
                >
                  {ctrl.label}
                </button>
              ))}
            </div>

            <span className="text-slate-500" aria-hidden="true">|</span>

            <button
              type="button"
              onClick={toggleLocale}
              className="inline-flex items-center gap-1 rounded border border-white/25 bg-white/10 px-2 py-0.5 font-medium text-white hover:bg-white/20 cursor-pointer"
              aria-label="Toggle language"
              title={locale === "en" ? "Switch to Hindi" : "Switch to English"}
            >
              <Globe className="h-3 w-3" />
              <span>{t("langToggle")}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Navigation Bar (Apuni Sarkar style underlined active links) */}
      <nav className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <div className="flex h-16 items-center justify-between gap-6">
          <Link
            href="/"
            className="flex items-center gap-3 text-slate-900 no-underline"
            aria-label="Land Record Verification - Home"
          >
            <PortalEmblem />
            <div>
              <p className="text-base font-extrabold tracking-wide leading-tight text-[#1A1A1A]">
                {t("brandTitle")}
              </p>
              <p className="text-[11px] font-medium text-[#723814]">
                {t("brandSubtitle")}
              </p>
            </div>
          </Link>

          <div className="hidden md:flex h-full items-stretch gap-8">
            {navItems.map(({ href, label }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex items-center border-b-2 text-sm transition-colors no-underline ${
                    active
                      ? "border-[#8B4513] font-semibold text-[#1A1A1A]"
                      : "border-transparent font-medium text-stone-600 hover:border-[#D6CEC2] hover:text-[#1A1A1A]"
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            aria-label="Toggle navigation menu"
            className="md:hidden inline-flex items-center justify-center rounded border border-[#D6CEC2] p-2 text-stone-700 hover:bg-[#FAF6F0] cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div id="mobile-nav" className="md:hidden border-t border-[#E5DDD3] py-3 space-y-1">
            {navItems.map(({ href, label }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`block rounded px-3 py-2 text-sm font-medium no-underline ${
                    active
                      ? "bg-[#8B4513] text-white"
                      : "text-stone-700 hover:bg-[#FAF6F0]"
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </div>
        )}
      </nav>
    </header>
  );
}
