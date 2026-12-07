"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Plane } from "lucide-react";

import { CountdownBanner } from "@/components/dashboard/CountdownBanner";
import { FlightDetailCard } from "@/components/flights/FlightDetailCard";
import { FlightEditModal } from "@/components/flights/FlightEditModal";
import { dispatchQuotaUpdated } from "@/components/layout/TopHeader";
import { formatKrw } from "@/lib/format";
import type {
  FlightTracker,
  FlightWithSnapshots,
  PriceSnapshot,
  QuotaStatus,
} from "@/types/database";

interface FlightsListResponse {
  flights?: FlightWithSnapshots[];
  message?: string;
}

interface RefreshFlightResponse {
  flight?: FlightTracker;
  snapshot?: PriceSnapshot;
  quota?: QuotaStatus;
  error?: string;
  retry_after_seconds?: number;
  message?: string;
}

interface FeedbackNotice {
  type: "success" | "error";
  text: string;
}

export function FlightsClient() {
  const [flights, setFlights] = useState<FlightWithSnapshots[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshingIds, setRefreshingIds] = useState<Record<string, boolean>>({});
  const [cooldownUntilById, setCooldownUntilById] = useState<
    Record<string, number>
  >({});
  const [editingFlight, setEditingFlight] =
    useState<FlightWithSnapshots | null>(null);
  const [notice, setNotice] = useState<FeedbackNotice | null>(null);

  const loadFlights = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await fetch("/api/flights?include_snapshots=true", {
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as FlightsListResponse;
      if (!response.ok || !data.flights) {
        setLoadError(data.message ?? "항공권 목록을 불러오지 못했습니다.");
        return;
      }
      setFlights(data.flights);
    } catch {
      setLoadError("네트워크 오류로 항공권 목록을 불러오지 못했습니다.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFlights();
  }, [loadFlights]);

  async function handleRefresh(flightId: string) {
    if (refreshingIds[flightId]) return;

    setRefreshingIds((prev) => ({ ...prev, [flightId]: true }));
    setNotice(null);

    try {
      const response = await fetch(`/api/flights/${flightId}/refresh`, {
        method: "POST",
      });
      const data = (await response
        .json()
        .catch(() => ({}))) as RefreshFlightResponse;

      if (data.quota) {
        dispatchQuotaUpdated(data.quota);
      }

      if (!response.ok) {
        if (
          response.status === 429 &&
          data.error === "COOLDOWN_ACTIVE" &&
          typeof data.retry_after_seconds === "number"
        ) {
          setCooldownUntilById((prev) => ({
            ...prev,
            [flightId]: Date.now() + data.retry_after_seconds! * 1000,
          }));
        }
        setNotice({
          type: "error",
          text: data.message ?? "실시간 조회에 실패했습니다.",
        });
        return;
      }

      if (data.flight && data.snapshot) {
        const updatedFlight = data.flight;
        const newSnapshot = data.snapshot;

        setFlights((prev) =>
          prev.map((item) =>
            item.id === updatedFlight.id
              ? {
                  ...updatedFlight,
                  snapshots: [newSnapshot, ...item.snapshots].slice(0, 60),
                }
              : item
          )
        );

        setNotice({
          type: "success",
          text:
            updatedFlight.latest_price_krw !== null
              ? `${updatedFlight.flight_number} 최신 운임이 업데이트되었습니다 (${formatKrw(updatedFlight.latest_price_krw)}).`
              : `${updatedFlight.flight_number} 조회 완료 — 현재 조건에 맞는 직항 운임이 없습니다.`,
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

  function handleSaved(updated: FlightTracker) {
    setFlights((prev) =>
      prev.map((item) =>
        item.id === updated.id
          ? { ...updated, snapshots: item.snapshots }
          : item
      )
    );
    setNotice({
      type: "success",
      text: `${updated.flight_number} 설정이 저장되었습니다.`,
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold tracking-wide text-ink-muted">
          대한항공 직항 · 로마 인 / 파리 아웃
        </p>
        <h1 className="text-xl font-bold text-ink-primary mt-0.5">
          항공권 시그널
        </h1>
      </div>

      <CountdownBanner />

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

      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl bg-surface border border-border p-5 space-y-4 animate-pulse"
            >
              <div className="h-5 w-40 rounded bg-surface-subtle" />
              <div className="h-8 w-36 rounded bg-surface-subtle" />
              <div className="h-16 w-full rounded-xl bg-surface-subtle" />
              <div className="h-9 w-full rounded-xl bg-surface-subtle" />
            </div>
          ))}
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-2xl bg-rise-bg border border-rise-border p-5 flex items-start justify-between gap-4"
        >
          <div className="flex items-start gap-2.5 text-sm text-rise-text">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">항공권 데이터를 불러오지 못했습니다</p>
              <p className="text-xs mt-1">{loadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadFlights()}
            className="h-9 px-3.5 rounded-xl bg-surface border border-rise-border text-xs font-semibold text-rise-text hover:bg-white transition-colors shrink-0 cursor-pointer"
          >
            다시 시도
          </button>
        </div>
      ) : flights.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-border p-8 text-center space-y-2">
          <div className="w-10 h-10 rounded-xl bg-brand-soft border border-atl-border flex items-center justify-center text-brand mx-auto">
            <Plane className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-ink-primary">
            등록된 항공권 트래커가 없습니다
          </p>
          <p className="text-xs text-ink-secondary">
            Supabase 마이그레이션(001_initial_schema.sql)을 적용하면 KE931·KE902 기본 시그널이 자동 등록됩니다.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {flights.map((flight) => (
            <FlightDetailCard
              key={flight.id}
              flight={flight}
              isRefreshing={Boolean(refreshingIds[flight.id])}
              cooldownUntilMs={cooldownUntilById[flight.id] ?? null}
              onRefresh={(id) => void handleRefresh(id)}
              onEdit={setEditingFlight}
            />
          ))}
        </div>
      )}

      <FlightEditModal
        flight={editingFlight}
        onClose={() => setEditingFlight(null)}
        onSaved={handleSaved}
      />
    </div>
  );
}
