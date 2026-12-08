"use client";

import React, { useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

export type SearchFieldType = "all" | "polygonId" | "bhoId" | "ownerName" | "cropType";

interface SearchBarProps {
  onSearch: (type: SearchFieldType, query: string) => void;
  placeholder?: string;
  initialQuery?: string;
  initialType?: SearchFieldType;
  searchLabel?: string;
}

export default function SearchBar({
  onSearch,
  placeholder,
  initialQuery = "",
  initialType = "all",
  searchLabel,
}: SearchBarProps) {
  const { t } = useLanguage();
  const [searchType, setSearchType] = useState<SearchFieldType>(initialType);
  const [query, setQuery] = useState(initialQuery);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const searchOptions: { value: SearchFieldType; label: string }[] = [
    { value: "all", label: t("searchFieldAll") },
    { value: "polygonId", label: t("searchFieldPolygon") },
    { value: "bhoId", label: t("searchFieldBhoomi") },
    { value: "ownerName", label: t("searchFieldOwner") },
    { value: "cropType", label: t("searchFieldCrop") },
  ];

  const selectedLabel =
    searchOptions.find((opt) => opt.value === searchType)?.label || t("searchFieldAll");
  const resolvedSearchLabel = searchLabel || t("searchBtn");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(searchType, query.trim());
  };

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-[560px]">
      <label htmlFor="land-search" className="sr-only">
        Search land records
      </label>
      <div className="flex rounded-xl border border-[#D6CEC2] bg-white p-1.5 shadow-sm focus-within:border-[#8B4513] focus-within:ring-2 focus-within:ring-[#8B4513]/20">
        <div className="relative">
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            aria-expanded={dropdownOpen}
            aria-haspopup="listbox"
            aria-label="Select search type"
            className="flex h-full items-center gap-1.5 rounded-lg border-r border-[#E5DDD3] bg-[#FAF6F0] px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#5C3A21] hover:bg-[#F3EAE0] transition-colors cursor-pointer whitespace-nowrap"
          >
            {selectedLabel}
            <ChevronDown
              className={`h-3.5 w-3.5 text-[#8B4513] transition-transform ${dropdownOpen ? "rotate-180" : ""
                }`}
            />
          </button>

          {dropdownOpen && (
            <ul
              role="listbox"
              className="absolute left-0 top-full z-40 mt-1.5 w-44 rounded-md border border-[#DFD5C7] bg-white py-1 shadow-lg"
            >
              {searchOptions.map((opt) => (
                <li key={opt.value}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={searchType === opt.value}
                    onClick={() => {
                      setSearchType(opt.value);
                      setDropdownOpen(false);
                    }}
                    className={`w-full px-3.5 py-2 text-left text-xs sm:text-sm transition-colors cursor-pointer ${searchType === opt.value
                      ? "bg-[#FAF6F0] font-semibold text-[#8B4513]"
                      : "text-stone-700 hover:bg-stone-50"
                      }`}
                  >
                    {opt.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <input
          id="land-search"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder || `Search by ${selectedLabel}...`}
          className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-[13px] sm:text-sm text-stone-900 placeholder-stone-400 outline-none"
          autoComplete="off"
        />

        <button
          type="submit"
          aria-label={resolvedSearchLabel}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[#8B4513] px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#723814] cursor-pointer"
        >
          <Search className="h-4 w-4" strokeWidth={2} />
          <span className="hidden sm:inline">{resolvedSearchLabel}</span>
        </button>
      </div>
    </form>
  );
}
