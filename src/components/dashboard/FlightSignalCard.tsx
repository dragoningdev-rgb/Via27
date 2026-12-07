"use client";

import { ArrowRight, ExternalLink, Plane } from "lucide-react";

import { PriceDeltaBadge } from "@/components/ui/PriceDeltaBadge";
import { RefreshButton } from "@/components/ui/RefreshButton";
import { Sparkline } from "@/components/ui/Sparkline";
import {
  buildGoogleFlightsUrl,
  buildKoreanAirUrl,
  formatKrw,
  formatKstDateTime,
  formatShortMonthDay,
  getTravelClassLabel,
} from "@/lib/format";
import type { FlightWithSnapshots } from "@/types/database";

interface FlightSignalCardProps {
  flight: FlightWithSnapshots;
  isRefreshing: boolean;
  cooldownUntilMs?: number | null;
  onRefresh: (flightId: string) => void;
}

export function FlightSignalCard({
  flight,
  isRefreshing,
  cooldownUntilMs = null,
  onRefresh,
}: FlightSignalCardProps) {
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

  const isAllTimeLow =
    flight.latest_price_krw !== null &&
    flight.lowest_price_krw !== null &&
    flight.latest_price_krw <= flight.lowest_price_krw;

  const isTargetHit =
    flight.latest_price_krw !== null &&
    flight.target_price_krw !== null &&
    flight.latest_price_krw <= flight.target_price_krw;

  const isUnavailable = flight.latest_match_type === "unavailable";
  const isFallback = flight.latest_match_type === "fallback";

  return (
    <article className="rounded-2xl bg-surface border border-border p-4 md:p-5 flex flex-col gap-3.5">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-brand bg-brand-soft border border-atl-border px-2 py-0.5 rounded-md num">
              <Plane className="w-3 h-3" aria-hidden="true" />
              {flight.flight_number}
            </span>
            <span className="text-xs font-semibold text-ink-secondary num inline-flex items-center gap-1">
              {flight.departure_id}
              <ArrowRight className="w-3 h-3 text-ink-muted" aria-hidden="true" />
              {flight.arrival_id}
            </span>
            <span className="text-xs text-ink-muted num">
              · {formatShortMonthDay(flight.departure_date)} · {cabinLabel}
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-muted num">
            {flight.booked_fare_class
              ? `예약 등급 ${flight.booked_fare_class}`
              : flight.label}
            {flight.target_price_krw !== null &&
              ` · 목표 ${formatKrw(flight.target_price_krw)}`}
          </p>
        </div>

        <span className="text-[11px] text-ink-muted num shrink-0">
          {formatKstDateTime(flight.last_checked_at)}
        </span>
      </div>

      {/* Price + Sparkline */}
      <div className="flex items-end justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-baseline gap-2">
            {isUnavailable ? (
              <span className="text-xl md:text-2xl font-bold tracking-tight leading-none text-ink-muted">
                직항 운임 없음
              </span>
            ) : flight.latest_price_krw !== null ? (
              <span className="text-2xl md:text-[28px] font-bold tracking-tight leading-none text-ink-primary num">
                {formatKrw(flight.latest_price_krw)}
              </span>
            ) : (
              <span className="text-xl md:text-2xl font-bold tracking-tight leading-none text-ink-muted">
                조회 대기
              </span>
            )}
            {previousDelta !== null && (
              <PriceDeltaBadge deltaKrw={previousDelta} />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isTargetHit && <PriceDeltaBadge statusBadge="target_hit" />}
            {isAllTimeLow && <PriceDeltaBadge statusBadge="all_time_low" />}
            {isFallback && <PriceDeltaBadge statusBadge="fallback" />}
          </div>
        </div>

        <Sparkline
          snapshots={flight.snapshots}
          width={116}
          height={36}
          className="shrink-0"
        />
      </div>

      {/* Quick Actions */}
      <div className="pt-2.5 border-t border-border/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <a
            href={koreanAirUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-subtle text-xs font-semibold text-ink-primary transition-colors"
          >
            <span>대한항공</span>
            <ExternalLink className="w-3 h-3 text-ink-muted" aria-hidden="true" />
          </a>
          <a
            href={googleFlightsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-subtle text-xs font-medium text-ink-secondary hover:text-ink-primary transition-colors"
          >
            <span>Google</span>
            <ExternalLink className="w-3 h-3 text-ink-muted" aria-hidden="true" />
          </a>
        </div>

        <RefreshButton
          lastCheckedAt={flight.last_checked_at}
          cooldownUntilMs={cooldownUntilMs}
          isLoading={isRefreshing}
          onRefresh={() => onRefresh(flight.id)}
          className="h-8 px-3"
        />
      </div>
    </article>
  );
}
