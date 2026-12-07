"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  Calculator,
  CalendarCheck2,
  CheckCircle2,
  CloudSun,
  ExternalLink,
  ShieldAlert,
  Sparkles,
  Wallet,
} from "lucide-react";

import { CountdownBanner } from "@/components/dashboard/CountdownBanner";
import { FlightSignalCard } from "@/components/dashboard/FlightSignalCard";
import { HotelSummaryList } from "@/components/dashboard/HotelSummaryList";
import { RecentAlertFeed } from "@/components/dashboard/RecentAlertFeed";
import { dispatchQuotaUpdated } from "@/components/layout/TopHeader";
import { formatDDay, formatKrw, getDDayCount } from "@/lib/format";
import type {
  DashboardPayload,
  FlightTracker,
  PriceSnapshot,
  QuotaStatus,
} from "@/types/database";

interface RefreshFlightResponse {
  flight?: FlightTracker;
  snapshot?: PriceSnapshot;
  quota?: QuotaStatus;
  error?: string;
  retry_after_seconds?: number;
  message?: string;
}

export function DashboardClient() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshingIds, setRefreshingIds] = useState<Record<string, boolean>>({});
  const [cooldownUntilById, setCooldownUntilById] = useState<
    Record<string, number>
  >({});
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);

    try {
      const response = await fetch("/api/dashboard", { cache: "no-store" });
      const json = (await response.json().catch(() => ({}))) as Partial<
        DashboardPayload & { message?: string }
      >;

      if (!response.ok || !json.settings || !json.quota) {
        setLoadError(json.message ?? "대시보드 데이터를 불러오지 못했습니다.");
        return;
      }

      const payload = json as DashboardPayload;
      setData(payload);
      dispatchQuotaUpdated(payload.quota);
    } catch {
      setLoadError("네트워크 오류로 대시보드를 불러오지 못했습니다.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function handleFlightRefresh(flightId: string) {
    if (refreshingIds[flightId]) return;
    setRefreshingIds((prev) => ({ ...prev, [flightId]: true }));
    setNotice(null);

    try {
      const response = await fetch(`/api/flights/${flightId}/refresh`, {
        method: "POST",
      });
      const json = (await response
        .json()
        .catch(() => ({}))) as RefreshFlightResponse;

      if (json.quota) {
        dispatchQuotaUpdated(json.quota);
      }

      if (!response.ok) {
        if (
          response.status === 429 &&
          json.error === "COOLDOWN_ACTIVE" &&
          typeof json.retry_after_seconds === "number"
        ) {
          setCooldownUntilById((prev) => ({
            ...prev,
            [flightId]: Date.now() + json.retry_after_seconds! * 1000,
          }));
        }
        setNotice({
          type: "error",
          text: json.message ?? "항공권 조회에 실패했습니다.",
        });
        return;
      }

      if (json.flight && json.snapshot) {
        const updated = json.flight;
        const snap = json.snapshot;
        setData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            quota: json.quota ?? prev.quota,
            flights: prev.flights.map((f) =>
              f.id === updated.id
                ? { ...updated, snapshots: [snap, ...f.snapshots].slice(0, 14) }
                : f
            ),
          };
        });

        setNotice({
          type: "success",
          text:
            updated.latest_price_krw !== null
              ? `${updated.flight_number} 최신 운임: ${formatKrw(updated.latest_price_krw)}`
              : `${updated.flight_number} 조회 완료 — 현재 직항 운임이 없습니다.`,
        });
      }
    } catch {
      setNotice({
        type: "error",
        text: "네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
      });
    } finally {
      setRefreshingIds((prev) => ({ ...prev, [flightId]: false }));
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 rounded-2xl bg-surface border border-border" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
          <div className="h-44 rounded-2xl bg-surface border border-border" />
          <div className="h-44 rounded-2xl bg-surface border border-border" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 md:gap-6">
          <div className="lg:col-span-2 h-64 rounded-2xl bg-surface border border-border" />
          <div className="h-64 rounded-2xl bg-surface border border-border" />
        </div>
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div
        role="alert"
        className="rounded-2xl bg-rise-bg border border-rise-border p-5 flex items-start justify-between gap-4"
      >
        <div className="flex items-start gap-2.5 text-sm text-rise-text">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold">대시보드를 불러오지 못했습니다</p>
            <p className="text-xs mt-1">{loadError ?? "알 수 없는 오류"}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="h-9 px-3.5 rounded-xl bg-surface border border-rise-border text-xs font-semibold text-rise-text hover:bg-white transition-colors shrink-0 cursor-pointer"
        >
          다시 시도
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Row 1: 91-Day Free Cancellation & Departure Countdown */}
      <CountdownBanner
        tripName={data.settings.trip_name}
        freeCancelDeadline={data.settings.free_cancel_deadline}
        tripStartDate={data.settings.trip_start_date}
      />

      {/* Quick On-Site Action Bar (v1.2) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <Link
          href="/ledger?add=1"
          className="h-11 px-3.5 rounded-xl bg-surface hover:bg-brand-soft/60 border border-border hover:border-atl-border flex items-center justify-center gap-2 text-xs font-semibold text-ink-primary transition-colors"
        >
          <Wallet className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
          <span className="truncate">💶 오늘 지출 기록</span>
        </Link>
        <Link
          href="/sos"
          className="h-11 px-3.5 rounded-xl bg-rise-bg/60 hover:bg-rise-bg border border-rise-border flex items-center justify-center gap-2 text-xs font-semibold text-rise-text transition-colors"
        >
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">🚨 SOS 비상카드</span>
        </Link>
        <Link
          href="/destinations"
          className="h-11 px-3.5 rounded-xl bg-surface hover:bg-surface-subtle border border-border flex items-center justify-center gap-2 text-xs font-semibold text-ink-primary transition-colors"
        >
          <CloudSun className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
          <span className="truncate">🌤️ 웹캠·휴무일</span>
        </Link>
        <Link
          href="/passes"
          className="h-11 px-3.5 rounded-xl bg-surface hover:bg-surface-subtle border border-border flex items-center justify-center gap-2 text-xs font-semibold text-ink-primary transition-colors"
        >
          <Calculator className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
          <span className="truncate">🏔️ 스위스 패스</span>
        </Link>
      </div>

      {notice && (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            notice.type === "error"
              ? "bg-rise-bg border-rise-border text-rise-text"
              : "bg-drop-bg border-drop-border text-drop-text"
          }`}
        >
          {notice.type === "error" ? (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Row 2: 2-Column Flight Signal Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-secondary">
            항공권 시그널
          </h2>
          <Link
            href="/flights"
            className="text-xs font-semibold text-brand hover:text-brand-hover inline-flex items-center gap-1"
          >
            <span>항공권 상세</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
          {data.flights.map((flight) => (
            <FlightSignalCard
              key={flight.id}
              flight={flight}
              isRefreshing={Boolean(refreshingIds[flight.id])}
              cooldownUntilMs={cooldownUntilById[flight.id] ?? null}
              onRefresh={(id) => void handleFlightRefresh(id)}
            />
          ))}
        </div>
      </section>

      {/* Row 3: Asymmetric Bento Split (2/3 Hotels + 1/3 Recent Alerts) */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5 md:gap-6">
        <div className="lg:col-span-2">
          <HotelSummaryList hotels={data.hotels} />
        </div>
        <div>
          <RecentAlertFeed alerts={data.recent_alerts} />
        </div>
      </section>

      {/* Row 4: v1.1 Planning Hub Quick Widgets */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5 md:gap-6">
        {/* Upcoming Booking Milestones Widget */}
        <div className="rounded-2xl bg-surface border border-border p-5 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarCheck2
                className="w-4 h-4 text-brand"
                aria-hidden="true"
              />
              <h2 className="text-sm font-semibold text-ink-primary">
                🎟️ 다가오는 주요 예매 D-Day
              </h2>
            </div>
            <Link
              href="/bookings"
              className="text-xs font-semibold text-brand hover:text-brand-hover inline-flex items-center gap-1"
            >
              <span>전체 캘린더</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          {data.upcoming_bookings.length === 0 ? (
            <p className="text-xs text-ink-muted rounded-xl bg-surface-subtle border border-border/70 p-4">
              예정된 예매 오픈 일정이 없습니다. 예매 캘린더에서 기차·페리·미술관 오픈일을 추가해 보세요.
            </p>
          ) : (
            <ul className="divide-y divide-border/70 border border-border/70 rounded-xl overflow-hidden">
              {data.upcoming_bookings.map((b) => {
                const datePart = b.open_date.slice(0, 10);
                const days = getDDayCount(datePart);
                const isToday = b.status === "open_today" || days <= 0;
                return (
                  <li
                    key={b.id}
                    className="px-3.5 py-2.5 bg-surface flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink-primary truncate">
                        {b.title}
                      </p>
                      {b.route_or_location && (
                        <p className="text-[11px] text-ink-muted truncate mt-0.5">
                          {b.route_or_location}
                        </p>
                      )}
                    </div>
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-full shrink-0 num ${
                        isToday
                          ? "bg-rise-bg text-rise-text border border-rise-border"
                          : days <= 3
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : "bg-brand-soft text-brand border border-atl-border"
                      }`}
                    >
                      {isToday ? "오늘 오픈!" : formatDDay(days)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Matched Couple Scraps + Swiss Pass Quick Link */}
        <div className="rounded-2xl bg-surface border border-border p-5 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-amber-600" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-ink-primary">
                📌 둘 다 찜한 스크랩 요약
              </h2>
            </div>
            <Link
              href="/scrap"
              className="text-xs font-semibold text-brand hover:text-brand-hover inline-flex items-center gap-1"
            >
              <span>스크랩 보드</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          {data.matched_scraps.length === 0 ? (
            <p className="text-xs text-ink-muted rounded-xl bg-surface-subtle border border-border/70 p-4">
              아직 용중·아리 둘 다 &apos;❤️ 가고 싶어요&apos;를 누른 스크랩이 없습니다. 스크랩 보드에서 링크를 모아 투표해 보세요.
            </p>
          ) : (
            <ul className="divide-y divide-amber-200/70 border border-amber-200 rounded-xl overflow-hidden">
              {data.matched_scraps.map((s) => (
                <li
                  key={s.id}
                  className="px-3.5 py-2.5 bg-amber-50/25 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-surface border border-amber-200 text-amber-800 shrink-0">
                      {s.city}
                    </span>
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-ink-primary hover:text-brand truncate inline-flex items-center gap-1"
                    >
                      <span className="truncate">{s.title}</span>
                      <ExternalLink
                        className="w-3 h-3 text-ink-muted shrink-0"
                        aria-hidden="true"
                      />
                    </a>
                  </div>
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700 shrink-0">
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    찜
                  </span>
                </li>
              ))}
            </ul>
          )}

          <Link
            href="/passes"
            className="mt-auto rounded-xl bg-surface-subtle hover:bg-brand-soft/60 border border-border hover:border-atl-border px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors"
          >
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink-primary">
              <Calculator className="w-4 h-4 text-brand" aria-hidden="true" />
              <span>스위스 교통패스 vs 반액카드 손익분기점 계산기</span>
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
