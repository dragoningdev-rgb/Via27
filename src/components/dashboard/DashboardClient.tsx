"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2 } from "lucide-react";

import { CountdownBanner } from "@/components/dashboard/CountdownBanner";
import { FlightSignalCard } from "@/components/dashboard/FlightSignalCard";
import { HotelSummaryList } from "@/components/dashboard/HotelSummaryList";
import { RecentAlertFeed } from "@/components/dashboard/RecentAlertFeed";
import { dispatchQuotaUpdated } from "@/components/layout/TopHeader";
import { formatKrw } from "@/lib/format";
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
    </div>
  );
}
