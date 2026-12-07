"use client";

import { Plus } from "lucide-react";

import type { HotelCity } from "@/types/database";

export type CityFilterValue = "all" | HotelCity;

const CITY_FILTERS: { value: CityFilterValue; label: string }[] = [
  { value: "all", label: "전체" },
  { value: "나폴리", label: "나폴리" },
  { value: "안시", label: "안시" },
  { value: "파리", label: "파리" },
  { value: "기타", label: "기타" },
];

interface CityFilterBarProps {
  selected: CityFilterValue;
  counts: Record<CityFilterValue, number>;
  onSelect: (city: CityFilterValue) => void;
  onAddHotel: () => void;
}

export function CityFilterBar({
  selected,
  counts,
  onSelect,
  onAddHotel,
}: CityFilterBarProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div
        role="tablist"
        aria-label="도시별 필터"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 -mx-1 px-1"
      >
        {CITY_FILTERS.map((item) => {
          const isActive = selected === item.value;
          const count = counts[item.value] ?? 0;

          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelect(item.value)}
              className={`h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                isActive
                  ? "bg-brand text-white shadow-xs"
                  : "bg-surface text-ink-secondary border border-border hover:bg-surface-subtle hover:text-ink-primary"
              }`}
            >
              <span>{item.label}</span>
              <span
                className={`text-[11px] num ${
                  isActive ? "text-white/85" : "text-ink-muted"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onAddHotel}
        className="h-10 sm:h-9 px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 cursor-pointer"
      >
        <Plus className="w-4 h-4" aria-hidden="true" />
        <span>숙소 추가</span>
      </button>
    </div>
  );
}
