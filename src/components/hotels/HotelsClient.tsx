"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Building2, CheckCircle2, Plus } from "lucide-react";

import {
  CityFilterBar,
  type CityFilterValue,
} from "@/components/hotels/CityFilterBar";
import { HotelCard } from "@/components/hotels/HotelCard";
import { HotelEditModal } from "@/components/hotels/HotelEditModal";
import { HotelWizardModal } from "@/components/hotels/HotelWizardModal";
import { dispatchQuotaUpdated } from "@/components/layout/TopHeader";
import { formatKrw } from "@/lib/format";
import type {
  HotelTracker,
  HotelWithSnapshots,
  PriceSnapshot,
  QuotaStatus,
} from "@/types/database";

interface HotelsListResponse {
  hotels?: HotelWithSnapshots[];
  message?: string;
}

interface RefreshHotelResponse {
  hotel?: HotelTracker;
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

export function HotelsClient() {
  const [hotels, setHotels] = useState<HotelWithSnapshots[]>([]);
  const [selectedCity, setSelectedCity] = useState<CityFilterValue>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshingIds, setRefreshingIds] = useState<Record<string, boolean>>({});
  const [cooldownUntilById, setCooldownUntilById] = useState<
    Record<string, number>
  >({});
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [editingHotel, setEditingHotel] = useState<HotelWithSnapshots | null>(
    null
  );
  const [notice, setNotice] = useState<FeedbackNotice | null>(null);

  const loadHotels = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await fetch("/api/hotels?include_snapshots=true", {
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as HotelsListResponse;
      if (!response.ok || !data.hotels) {
        setLoadError(data.message ?? "숙소 목록을 불러오지 못했습니다.");
        return;
      }
      setHotels(data.hotels);
    } catch {
      setLoadError("네트워크 오류로 숙소 목록을 불러오지 못했습니다.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHotels();
  }, [loadHotels]);

  const counts = useMemo<Record<CityFilterValue, number>>(() => {
    const result: Record<CityFilterValue, number> = {
      all: hotels.length,
      나폴리: 0,
      안시: 0,
      파리: 0,
      기타: 0,
    };
    for (const hotel of hotels) {
      result[hotel.city] += 1;
    }
    return result;
  }, [hotels]);

  const visibleHotels = useMemo(() => {
    if (selectedCity === "all") return hotels;
    return hotels.filter((h) => h.city === selectedCity);
  }, [hotels, selectedCity]);

  async function handleRefresh(hotelId: string) {
    if (refreshingIds[hotelId]) return;

    setRefreshingIds((prev) => ({ ...prev, [hotelId]: true }));
    setNotice(null);

    try {
      const response = await fetch(`/api/hotels/${hotelId}/refresh`, {
        method: "POST",
      });
      const data = (await response
        .json()
        .catch(() => ({}))) as RefreshHotelResponse;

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
            [hotelId]: Date.now() + data.retry_after_seconds! * 1000,
          }));
        }
        setNotice({
          type: "error",
          text: data.message ?? "숙소 실시간 조회에 실패했습니다.",
        });
        return;
      }

      if (data.hotel && data.snapshot) {
        const updatedHotel = data.hotel;
        const newSnapshot = data.snapshot;

        setHotels((prev) =>
          prev.map((item) =>
            item.id === updatedHotel.id
              ? {
                  ...updatedHotel,
                  snapshots: [newSnapshot, ...item.snapshots].slice(0, 60),
                }
              : item
          )
        );

        setNotice({
          type: "success",
          text: updatedHotel.is_available && updatedHotel.latest_price_krw !== null
            ? `${updatedHotel.name} 최저가 업데이트: ${formatKrw(updatedHotel.latest_price_krw)} (${updatedHotel.latest_ota_name ?? "OTA"})`
            : `${updatedHotel.name} 조회 완료 — 현재 해당 일정에 예약 가능한 객실이 없습니다.`,
        });
      }
    } catch {
      setNotice({
        type: "error",
        text: "네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
      });
    } finally {
      setRefreshingIds((prev) => ({ ...prev, [hotelId]: false }));
    }
  }

  function handleCreated(hotel: HotelTracker) {
    setHotels((prev) => [{ ...hotel, snapshots: [] }, ...prev]);
    setNotice({
      type: "success",
      text: `${hotel.name}이(가) 워치리스트에 추가되었습니다. '지금 조회'를 눌러 OTA별 최저가를 확인해 보세요.`,
    });
  }

  function handleSaved(updated: HotelTracker) {
    setHotels((prev) =>
      prev.map((item) =>
        item.id === updated.id
          ? { ...updated, snapshots: item.snapshots }
          : item
      )
    );
    setNotice({
      type: "success",
      text: `${updated.name} 설정이 저장되었습니다.`,
    });
  }

  function handleDeleted(hotelId: string) {
    setHotels((prev) => prev.filter((item) => item.id !== hotelId));
    setNotice({
      type: "success",
      text: "숙소가 워치리스트에서 삭제되었습니다.",
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold tracking-wide text-ink-muted">
          나폴리 · 안시 · 파리 숙소 OTA 최저가 추적
        </p>
        <h1 className="text-xl font-bold text-ink-primary mt-0.5">
          숙소 워치리스트
        </h1>
      </div>

      <CityFilterBar
        selected={selectedCity}
        counts={counts}
        onSelect={setSelectedCity}
        onAddHotel={() => setIsWizardOpen(true)}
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

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl bg-surface border border-border p-4 space-y-3 animate-pulse"
            >
              <div className="flex gap-3">
                <div className="w-20 h-20 rounded-xl bg-surface-subtle shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-16 rounded bg-surface-subtle" />
                  <div className="h-4 w-3/4 rounded bg-surface-subtle" />
                  <div className="h-3 w-1/2 rounded bg-surface-subtle" />
                </div>
              </div>
              <div className="h-8 w-32 rounded bg-surface-subtle" />
              <div className="h-14 w-full rounded-xl bg-surface-subtle" />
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
              <p className="font-semibold">숙소 목록을 불러오지 못했습니다</p>
              <p className="text-xs mt-1">{loadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadHotels()}
            className="h-9 px-3.5 rounded-xl bg-surface border border-rise-border text-xs font-semibold text-rise-text hover:bg-white transition-colors shrink-0 cursor-pointer"
          >
            다시 시도
          </button>
        </div>
      ) : visibleHotels.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-border p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-brand-soft border border-atl-border flex items-center justify-center text-brand mx-auto">
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-ink-primary">
              {selectedCity === "all"
                ? "등록된 숙소가 없습니다"
                : `${selectedCity}에 등록된 숙소가 없습니다`}
            </p>
            <p className="text-xs text-ink-secondary">
              숙소를 검색해 등록하면 Agoda·Booking.com 등 상위 5개 OTA 최저가와 객실 재오픈을 자동으로 추적합니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsWizardOpen(true)}
            className="h-10 px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>첫 숙소 추가하기</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleHotels.map((hotel) => (
            <HotelCard
              key={hotel.id}
              hotel={hotel}
              isRefreshing={Boolean(refreshingIds[hotel.id])}
              cooldownUntilMs={cooldownUntilById[hotel.id] ?? null}
              onRefresh={(id) => void handleRefresh(id)}
              onEdit={setEditingHotel}
            />
          ))}
        </div>
      )}

      <HotelWizardModal
        open={isWizardOpen}
        defaultCity={selectedCity === "all" ? "파리" : selectedCity}
        onClose={() => setIsWizardOpen(false)}
        onCreated={handleCreated}
      />

      <HotelEditModal
        hotel={editingHotel}
        onClose={() => setEditingHotel(null)}
        onSaved={handleSaved}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
