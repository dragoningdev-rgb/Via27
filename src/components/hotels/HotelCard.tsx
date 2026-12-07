"use client";

import { useState } from "react";
import {
  Building2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  PauseCircle,
  Pencil,
  Star,
  TrendingUp,
} from "lucide-react";

import { PriceTrendChart } from "@/components/flights/PriceTrendChart";
import { HotelOtaBreakdown } from "@/components/hotels/HotelOtaBreakdown";
import { PriceDeltaBadge } from "@/components/ui/PriceDeltaBadge";
import { RefreshButton } from "@/components/ui/RefreshButton";
import {
  diffCalendarDays,
  formatKrw,
  formatKrwDelta,
  formatKstDateTime,
  formatShortMonthDay,
} from "@/lib/format";
import type { HotelWithSnapshots } from "@/types/database";

interface HotelCardProps {
  hotel: HotelWithSnapshots;
  isRefreshing: boolean;
  cooldownUntilMs?: number | null;
  onRefresh: (hotelId: string) => void;
  onEdit: (hotel: HotelWithSnapshots) => void;
}

export function HotelCard({
  hotel,
  isRefreshing,
  cooldownUntilMs = null,
  onRefresh,
  onEdit,
}: HotelCardProps) {
  const [isOtaExpanded, setIsOtaExpanded] = useState(false);
  const [isChartExpanded, setIsChartExpanded] = useState(false);

  const nights = Math.max(
    1,
    diffCalendarDays(hotel.check_in_date, hotel.check_out_date)
  );
  const cityLabel =
    hotel.city === "기타" && hotel.custom_city_name
      ? hotel.custom_city_name
      : hotel.city;

  const previousDelta =
    hotel.latest_price_krw !== null && hotel.previous_price_krw !== null
      ? hotel.latest_price_krw - hotel.previous_price_krw
      : null;

  const bookedDiff =
    hotel.latest_price_krw !== null && hotel.booked_price_krw !== null
      ? hotel.latest_price_krw - hotel.booked_price_krw
      : null;

  const isAllTimeLow =
    hotel.is_available &&
    hotel.latest_price_krw !== null &&
    hotel.lowest_price_krw !== null &&
    hotel.latest_price_krw <= hotel.lowest_price_krw;

  const isTargetHit =
    hotel.is_available &&
    hotel.latest_price_krw !== null &&
    hotel.target_price_krw !== null &&
    hotel.latest_price_krw <= hotel.target_price_krw;

  const otaOffers = Array.isArray(hotel.latest_ota_breakdown)
    ? hotel.latest_ota_breakdown
    : [];

  return (
    <article
      className={`rounded-2xl bg-surface border border-border overflow-hidden flex flex-col transition-opacity ${
        hotel.is_active ? "" : "opacity-75"
      }`}
    >
      {/* Top Thumbnail + Identity */}
      <div className="p-4 flex gap-3.5 items-start">
        <div className="w-20 h-20 rounded-xl bg-surface-subtle border border-border/80 overflow-hidden shrink-0 flex items-center justify-center">
          {hotel.thumbnail_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={hotel.thumbnail_url}
              alt={hotel.name}
              loading="lazy"
              className="w-full h-full object-cover"
            />
          ) : (
            <Building2 className="w-6 h-6 text-ink-muted" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-brand-soft text-brand border border-atl-border">
                {cityLabel}
              </span>
              {hotel.star_rating && (
                <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-surface-subtle text-ink-secondary">
                  {hotel.star_rating}
                </span>
              )}
              {!hotel.is_active && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-slate-100 text-ink-muted">
                  <PauseCircle className="w-3 h-3" aria-hidden="true" />
                  꺼짐
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onEdit(hotel)}
              aria-label={`${hotel.name} 편집`}
              className="w-8 h-8 rounded-lg border border-border bg-surface hover:bg-surface-subtle text-ink-secondary hover:text-ink-primary flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <h3 className="mt-1.5 text-sm font-semibold text-ink-primary leading-snug line-clamp-2">
            {hotel.name}
          </h3>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-secondary num">
            <span>
              {formatShortMonthDay(hotel.check_in_date)}~
              {formatShortMonthDay(hotel.check_out_date)} ({nights}박 · 성인{" "}
              {hotel.adults}명)
            </span>
            {hotel.review_score !== null && (
              <span className="inline-flex items-center gap-0.5 text-ink-secondary">
                <Star
                  className="w-3 h-3 fill-amber-400 text-amber-400"
                  aria-hidden="true"
                />
                <span className="font-semibold text-ink-primary">
                  {hotel.review_score.toFixed(1)}
                </span>
                {hotel.review_count !== null && (
                  <span className="text-ink-muted">
                    ({hotel.review_count.toLocaleString("ko-KR")})
                  </span>
                )}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Price Telemetry */}
      <div className="px-4 pb-4 space-y-3 flex-1 flex flex-col">
        <div className="space-y-1.5">
          {!hotel.is_available ? (
            <div className="flex items-center gap-2">
              <span className="text-xl font-bold text-ink-muted">예약 불가</span>
              <PriceDeltaBadge statusBadge="sold_out" />
            </div>
          ) : hotel.latest_price_krw !== null ? (
            <>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight leading-none text-ink-primary num">
                  {formatKrw(hotel.latest_price_krw)}
                </span>
                {previousDelta !== null && (
                  <PriceDeltaBadge deltaKrw={previousDelta} />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-secondary">
                {hotel.latest_price_per_night_krw !== null && (
                  <span className="num">
                    1박 약 {formatKrw(hotel.latest_price_per_night_krw)}
                  </span>
                )}
                {hotel.latest_ota_name && (
                  <span className="font-semibold text-drop-text">
                    {hotel.latest_ota_name} 최저가
                  </span>
                )}
              </div>
            </>
          ) : (
            <span className="text-xl font-bold text-ink-muted">조회 대기</span>
          )}

          {(isTargetHit || isAllTimeLow) && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {isTargetHit && <PriceDeltaBadge statusBadge="target_hit" />}
              {isAllTimeLow && <PriceDeltaBadge statusBadge="all_time_low" />}
            </div>
          )}
        </div>

        {/* Metrics Inset */}
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-subtle border border-border/70 p-2.5">
          <div>
            <p className="text-[11px] font-medium text-ink-muted">목표가</p>
            <p className="text-xs font-semibold text-ink-primary num mt-0.5">
              {hotel.target_price_krw !== null
                ? formatKrw(hotel.target_price_krw)
                : "미설정"}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-ink-muted">역대 최저가</p>
            <p className="text-xs font-semibold text-ink-primary num mt-0.5">
              {hotel.lowest_price_krw !== null
                ? formatKrw(hotel.lowest_price_krw)
                : "—"}
            </p>
          </div>
          {hotel.booked_price_krw !== null && (
            <div className="col-span-2 pt-1.5 border-t border-border/60 flex items-center justify-between gap-2 text-xs num">
              <span className="text-ink-muted">
                예약가 {formatKrw(hotel.booked_price_krw)} 대비
              </span>
              {bookedDiff !== null ? (
                <span
                  className={`font-bold ${
                    bookedDiff < 0
                      ? "text-drop-text"
                      : bookedDiff > 0
                        ? "text-rise-text"
                        : "text-ink-secondary"
                  }`}
                >
                  {bookedDiff < 0 ? "▼ " : bookedDiff > 0 ? "▲ " : ""}
                  {formatKrwDelta(bookedDiff)}
                </span>
              ) : (
                <span className="text-ink-muted">—</span>
              )}
            </div>
          )}
        </div>

        {/* Optional Memo */}
        {hotel.memo && (
          <p className="text-xs text-ink-secondary leading-relaxed line-clamp-2">
            {hotel.memo}
          </p>
        )}

        {/* Expandable Top-5 OTA Breakdown */}
        <div>
          <button
            type="button"
            onClick={() => setIsOtaExpanded((prev) => !prev)}
            className="w-full h-8 px-3 rounded-lg border border-border bg-surface hover:bg-surface-subtle text-xs font-medium text-ink-secondary flex items-center justify-between transition-colors cursor-pointer"
          >
            <span className="num">
              OTA 가격 비교 {otaOffers.length > 0 ? `(${otaOffers.length}개)` : ""}
            </span>
            {isOtaExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          {isOtaExpanded && (
            <div className="mt-2">
              <HotelOtaBreakdown
                offers={otaOffers}
                hasChecked={hotel.last_checked_at !== null}
              />
            </div>
          )}
        </div>

        {/* Expandable Price Trend Chart */}
        <div>
          <button
            type="button"
            onClick={() => setIsChartExpanded((prev) => !prev)}
            className="w-full h-8 px-3 rounded-lg border border-border bg-surface hover:bg-surface-subtle text-xs font-medium text-ink-secondary flex items-center justify-between transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5 num">
              <TrendingUp className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              가격 추세 ({hotel.snapshots.length}건)
            </span>
            {isChartExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          {isChartExpanded && (
            <div className="mt-2">
              <PriceTrendChart
                snapshots={hotel.snapshots}
                targetPriceKrw={hotel.target_price_krw}
                bookedPriceKrw={hotel.booked_price_krw}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="mt-auto pt-2.5 border-t border-border/70 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted num">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" aria-hidden="true" />
              최근 조회: {formatKstDateTime(hotel.last_checked_at)}
            </span>
            <span>{hotel.check_interval_hours}시간 주기</span>
          </div>

          <div className="flex items-center gap-2">
            {hotel.latest_booking_url ? (
              <a
                href={hotel.latest_booking_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1 h-9 px-3 rounded-xl border border-border bg-surface hover:bg-surface-subtle text-xs font-semibold text-ink-primary transition-colors"
              >
                <span className="truncate">최저가 바로 예약</span>
                <ExternalLink
                  className="w-3.5 h-3.5 text-ink-muted shrink-0"
                  aria-hidden="true"
                />
              </a>
            ) : (
              <span className="flex-1 inline-flex items-center justify-center h-9 px-3 rounded-xl border border-border/60 bg-surface-subtle text-xs font-medium text-ink-muted">
                조회 후 예약 링크 생성
              </span>
            )}

            <RefreshButton
              lastCheckedAt={hotel.last_checked_at}
              cooldownUntilMs={cooldownUntilMs}
              isLoading={isRefreshing}
              onRefresh={() => onRefresh(hotel.id)}
              className="shrink-0"
            />
          </div>
        </div>
      </div>
    </article>
  );
}
