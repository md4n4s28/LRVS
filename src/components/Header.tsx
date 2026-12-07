"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, Globe, Home, Landmark, Map as MapIcon, Menu, X } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

export default function Header() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { locale, toggleLocale, t } = useLanguage();

  const navItems = [
    { href: "/", label: t("navHome"), icon: Home },
    { href: "/land-records", label: t("navRecords"), icon: FileText },
    { href: "/map-view", label: t("navMap"), icon: MapIcon },
  ];

  return (
    <header className="sticky top-0 z-50 bg-navy-900/95 backdrop-blur-md shadow-lg border-b border-white/10 print:hidden">
      <div className="h-1 bg-gradient-to-r from-gov-green-500 via-gov-gold-500 to-gov-green-500" />
      <nav className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-3 text-white no-underline group"
            aria-label="Land Record Verification — Home"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20 transition-all group-hover:bg-white/15 group-hover:ring-gov-green-400/50">
              <Landmark className="h-5 w-5 text-gov-green-400" />
            </div>
            <div className="hidden sm:block">
              <p className="text-sm font-bold leading-tight tracking-wide text-white">
                {t("brandTitle")}
              </p>
              <p className="text-[11px] font-medium text-navy-300">
                {t("brandSubtitle")}
              </p>
            </div>
          </Link>

          <div className="hidden md:flex items-center gap-1.5">
            {navItems.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all no-underline ${
                    active
                      ? "bg-white/15 text-white shadow-inner ring-1 ring-white/15"
                      : "text-navy-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? "text-gov-green-400" : ""}`} />
                  {label}
                </Link>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleLocale}
              className="flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-semibold text-navy-100 transition-all hover:bg-white/15 hover:text-white cursor-pointer"
              aria-label="Toggle language"
              title={locale === "en" ? "Switch to Hindi" : "Switch to English"}
            >
              <Globe className="h-3.5 w-3.5 text-gov-green-400" />
              <span>{t("langToggle")}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav"
              aria-label="Toggle navigation menu"
              className="md:hidden flex items-center justify-center rounded-lg p-2 text-navy-200 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div id="mobile-nav" className="md:hidden border-t border-white/10 py-3 space-y-1">
            {navItems.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors no-underline ${
                    active
                      ? "bg-white/15 text-white"
                      : "text-navy-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4 text-gov-green-400" />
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
