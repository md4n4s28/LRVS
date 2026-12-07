"use client";

import React, { useState } from "react";
import { ChevronDown, Search } from "lucide-react";

export type SearchFieldType = "all" | "polygonId" | "bhoId" | "ownerName" | "cropType";

const SEARCH_OPTIONS: { value: SearchFieldType; label: string }[] = [
  { value: "all", label: "All Fields" },
  { value: "polygonId", label: "Polygon ID" },
  { value: "bhoId", label: "Bhoomi ID" },
  { value: "ownerName", label: "Owner Name" },
  { value: "cropType", label: "Crop Type" },
];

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
  searchLabel = "Search",
}: SearchBarProps) {
  const [searchType, setSearchType] = useState<SearchFieldType>(initialType);
  const [query, setQuery] = useState(initialQuery);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const selectedLabel =
    SEARCH_OPTIONS.find((opt) => opt.value === searchType)?.label || "All Fields";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(searchType, query.trim());
  };

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-2xl">
      <label htmlFor="land-search" className="sr-only">
        Search land records
      </label>
      <div className="flex rounded-xl border-2 border-navy-200/80 bg-white shadow-md transition-all focus-within:border-navy-500 focus-within:shadow-lg">
        <div className="relative">
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            aria-expanded={dropdownOpen}
            aria-haspopup="listbox"
            aria-label="Select search type"
            className="flex h-full items-center gap-1.5 rounded-l-xl border-r border-navy-100 bg-navy-50 px-3.5 sm:px-4 py-3.5 text-xs sm:text-sm font-semibold text-navy-700 hover:bg-navy-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            {selectedLabel}
            <ChevronDown
              className={`h-4 w-4 transition-transform ${
                dropdownOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {dropdownOpen && (
            <ul
              role="listbox"
              className="absolute left-0 top-full z-20 mt-1.5 w-48 rounded-xl border border-gray-200 bg-white py-1 shadow-xl"
            >
              {SEARCH_OPTIONS.map((opt) => (
                <li key={opt.value}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={searchType === opt.value}
                    onClick={() => {
                      setSearchType(opt.value);
                      setDropdownOpen(false);
                    }}
                    className={`w-full px-4 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                      searchType === opt.value
                        ? "bg-navy-50 font-semibold text-navy-900"
                        : "text-gray-700 hover:bg-gray-50"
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
          className="min-w-0 flex-1 bg-transparent px-4 py-3.5 text-sm text-gray-900 placeholder-gray-400 outline-none"
          autoComplete="off"
        />

        <button
          type="submit"
          aria-label={searchLabel}
          className="flex items-center gap-2 rounded-r-xl bg-navy-700 px-5 sm:px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-navy-800 active:bg-navy-900 cursor-pointer"
        >
          <Search className="h-4 w-4" />
          <span className="hidden sm:inline">{searchLabel}</span>
        </button>
      </div>
    </form>
  );
}
