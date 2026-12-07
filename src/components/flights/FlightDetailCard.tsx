"use client";

import { useState } from "react";
import {
  Plane,
  ExternalLink,
  Pencil,
  Clock,
  ArrowRight,
  PauseCircle,
  TrendingUp,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

import { PriceTrendChart } from "@/components/flights/PriceTrendChart";
import { PriceDeltaBadge } from "@/components/ui/PriceDeltaBadge";
import { RefreshButton } from "@/components/ui/RefreshButton";
import {
  buildGoogleFlightsUrl,
  buildKoreanAirUrl,
  formatKrw,
  formatKrwDelta,
  formatKstDateTime,
  getTravelClassLabel,
} from "@/lib/format";
import type { FlightWithSnapshots } from "@/types/database";

interface FlightDetailCardProps {
  flight: FlightWithSnapshots;
  isRefreshing: boolean;
  cooldownUntilMs?: number | null;
  onRefresh: (flightId: string) => void;
  onEdit: (flight: FlightWithSnapshots) => void;
}

export function FlightDetailCard({
  flight,
  isRefreshing,
  cooldownUntilMs = null,
  onRefresh,
  onEdit,
}: FlightDetailCardProps) {
  const [showChart, setShowChart] = useState(flight.snapshots.length > 0);
  const cabinLabel = getTravelClassLabel(flight.travel_class);
  const koreanAirUrl = buildKoreanAirUrl();
  const googleFlightsUrl =
    flight.latest_booking_url ||
    buildGoogleFlightsUrl({
      departureId: flight.departure_id,
      arrivalId: flight.arrival_id,
      departureDate: flight.departure_date,
    });

  const previousDelta =
    flight.latest_price_krw !== null && flight.previous_price_krw !== null
      ? flight.latest_price_krw - flight.previous_price_krw
      : null;

  const bookedDiff =
    flight.latest_price_krw !== null && flight.booked_price_krw !== null
      ? flight.latest_price_krw - flight.booked_price_krw
      : null;

  const isAllTimeLow =
    flight.latest_price_krw !== null &&
    flight.lowest_price_krw !== null &&
    flight.latest_price_krw <= flight.lowest_price_krw;

  const isTargetHit =
    flight.latest_price_krw !== null &&
    flight.target_price_krw !== null &&
    flight.latest_price_krw <= flight.target_price_krw;

  const isFallback = flight.latest_match_type === "fallback";
  const isUnavailable = flight.latest_match_type === "unavailable";

  return (
    <article
      className={`rounded-2xl bg-surface border border-border p-5 flex flex-col gap-4 transition-opacity ${
        flight.is_active ? "" : "opacity-75"
      }`}
    >
      {/* Top Row: Label, Route, Badges */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-brand bg-brand-soft border border-atl-border px-2 py-0.5 rounded-md num">
              <Plane className="w-3 h-3" aria-hidden="true" />
              {flight.flight_number}
            </span>
            <span className="text-xs font-semibold text-ink-secondary bg-surface-subtle border border-border px-2 py-0.5 rounded-md">
              {cabinLabel}
            </span>
            {flight.booked_fare_class && (
              <span className="text-xs font-semibold text-ink-primary bg-surface-subtle border border-border px-2 py-0.5 rounded-md">
                예약 등급 {flight.booked_fare_class}
              </span>
            )}
            {!flight.is_active && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted bg-slate-100 px-2 py-0.5 rounded-md">
                <PauseCircle className="w-3 h-3" aria-hidden="true" />
                자동조회 꺼짐
              </span>
            )}
          </div>

          <h3 className="mt-2 text-base font-semibold text-ink-primary leading-snug">
            {flight.label}
          </h3>

          <div className="mt-1 flex items-center gap-2 text-xs text-ink-secondary num">
            <span className="font-semibold text-ink-primary inline-flex items-center gap-1">
              {flight.departure_id}
              <ArrowRight className="w-3 h-3 text-ink-muted" aria-hidden="true" />
              {flight.arrival_id}
            </span>
            <span className="text-border-strong">·</span>
            <span>{flight.departure_date}</span>
            <span className="text-border-strong">·</span>
            <span>{flight.check_interval_hours}시간 주기</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onEdit(flight)}
          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-subtle text-xs font-medium text-ink-secondary hover:text-ink-primary transition-colors shrink-0 cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
          <span>편집</span>
        </button>
      </div>

      {/* Hero Price + Semantic Badges */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline gap-2.5">
          {isUnavailable ? (
            <span className="text-2xl md:text-[28px] font-bold tracking-tight leading-none text-ink-muted">
              직항 운임 없음
            </span>
          ) : flight.latest_price_krw !== null ? (
            <span className="text-2xl md:text-[28px] font-bold tracking-tight leading-none text-ink-primary num">
              {formatKrw(flight.latest_price_krw)}
            </span>
          ) : (
            <span className="text-2xl md:text-[28px] font-bold tracking-tight leading-none text-ink-muted">
              조회 대기
            </span>
          )}

          {previousDelta !== null && <PriceDeltaBadge deltaKrw={previousDelta} />}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isTargetHit && <PriceDeltaBadge statusBadge="target_hit" />}
          {isAllTimeLow && <PriceDeltaBadge statusBadge="all_time_low" />}
          {isFallback && <PriceDeltaBadge statusBadge="fallback" />}
        </div>
      </div>

      {/* Telemetry Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 rounded-xl bg-surface-subtle border border-border/70 p-3">
        <div>
          <p className="text-[11px] font-medium text-ink-muted">목표가</p>
          <p className="mt-0.5 text-sm font-semibold text-ink-primary num">
            {flight.target_price_krw !== null
              ? formatKrw(flight.target_price_krw)
              : "미설정"}
          </p>
        </div>

        <div>
          <p className="text-[11px] font-medium text-ink-muted">역대 최저가</p>
          <p className="mt-0.5 text-sm font-semibold text-ink-primary num">
            {flight.lowest_price_krw !== null
              ? formatKrw(flight.lowest_price_krw)
              : "—"}
          </p>
        </div>

        <div className="col-span-2 sm:col-span-1">
          <p className="text-[11px] font-medium text-ink-muted">예약가 대비</p>
          {flight.booked_price_krw !== null ? (
            <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5 num">
              {bookedDiff !== null ? (
                <span
                  className={`text-sm font-bold ${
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
                <span className="text-sm font-semibold text-ink-secondary">
                  {formatKrw(flight.booked_price_krw)}
                </span>
              )}
              {bookedDiff !== null && (
                <span className="text-[11px] text-ink-muted">
                  (예약 {formatKrw(flight.booked_price_krw)})
                </span>
              )}
            </div>
          ) : (
            <p className="mt-0.5 text-sm font-medium text-ink-muted">미입력</p>
          )}
        </div>
      </div>

      {/* Optional Memo */}
      {flight.memo && (
        <p className="text-xs text-ink-secondary leading-relaxed">
          {flight.memo}
        </p>
      )}

      {/* Historical Price Trend Chart */}
      <div>
        <button
          type="button"
          onClick={() => setShowChart((prev) => !prev)}
          className="w-full h-8 px-3 rounded-lg border border-border bg-surface hover:bg-surface-subtle text-xs font-medium text-ink-secondary flex items-center justify-between transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 num">
            <TrendingUp className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
            가격 변동 추세 ({flight.snapshots.length}건)
          </span>
          {showChart ? (
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>

        {showChart && (
          <div className="mt-2">
            <PriceTrendChart
              snapshots={flight.snapshots}
              targetPriceKrw={flight.target_price_krw}
              bookedPriceKrw={flight.booked_price_krw}
            />
          </div>
        )}
      </div>

      {/* Footer Actions & Last Checked */}
      <div className="pt-2 border-t border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-xs text-ink-muted num">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>최근 조회: {formatKstDateTime(flight.last_checked_at)}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={koreanAirUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-xl border border-border bg-surface hover:bg-surface-subtle text-xs font-semibold text-ink-primary transition-colors"
          >
            <span>대한항공 열기</span>
            <ExternalLink className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
          </a>

          <a
            href={googleFlightsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-xl border border-border bg-surface hover:bg-surface-subtle text-xs font-semibold text-ink-secondary hover:text-ink-primary transition-colors"
          >
            <span>Google Flights</span>
            <ExternalLink className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
          </a>

          <RefreshButton
            lastCheckedAt={flight.last_checked_at}
            cooldownUntilMs={cooldownUntilMs}
            isLoading={isRefreshing}
            onRefresh={() => onRefresh(flight.id)}
          />
        </div>
      </div>
    </article>
  );
}
