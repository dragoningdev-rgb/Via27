"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, Loader2 } from "lucide-react";

import { ResponsiveModal } from "@/components/ui/ResponsiveModal";
import type {
  FlightCheckIntervalHours,
  FlightTracker,
  FlightWithSnapshots,
} from "@/types/database";

interface FlightEditModalProps {
  flight: FlightWithSnapshots | null;
  onClose: () => void;
  onSaved: (updated: FlightTracker) => void;
}

interface PatchResponse {
  flight?: FlightTracker;
  message?: string;
}

function parseOptionalInt(value: string): number | null {
  const cleaned = value.replace(/,/g, "").trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed);
}

export function FlightEditModal({
  flight,
  onClose,
  onSaved,
}: FlightEditModalProps) {
  const [bookedFareClass, setBookedFareClass] = useState("");
  const [bookedPrice, setBookedPrice] = useState("");
  const [targetPrice, setTargetPrice] = useState("");
  const [dropThreshold, setDropThreshold] = useState("50000");
  const [checkInterval, setCheckInterval] = useState<FlightCheckIntervalHours>(12);
  const [isActive, setIsActive] = useState(true);
  const [memo, setMemo] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!flight) return;
    setBookedFareClass(flight.booked_fare_class ?? "");
    setBookedPrice(
      flight.booked_price_krw !== null ? String(flight.booked_price_krw) : ""
    );
    setTargetPrice(
      flight.target_price_krw !== null ? String(flight.target_price_krw) : ""
    );
    setDropThreshold(String(flight.alert_drop_threshold_krw));
    setCheckInterval(flight.check_interval_hours);
    setIsActive(flight.is_active);
    setMemo(flight.memo ?? "");
    setErrorMessage(null);
  }, [flight]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!flight || isSaving) return;

    const thresholdNumber = parseOptionalInt(dropThreshold);
    if (thresholdNumber === null) {
      setErrorMessage("하락 알림 기준 금액을 0 이상의 숫자로 입력해 주세요.");
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/flights/${flight.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booked_fare_class: bookedFareClass.trim().toUpperCase() || null,
          booked_price_krw: parseOptionalInt(bookedPrice),
          target_price_krw: parseOptionalInt(targetPrice),
          alert_drop_threshold_krw: thresholdNumber,
          check_interval_hours: checkInterval,
          is_active: isActive,
          memo: memo.trim() || null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as PatchResponse;
      if (!response.ok || !data.flight) {
        setErrorMessage(data.message ?? "항공권 설정 저장에 실패했습니다.");
        return;
      }

      onSaved(data.flight);
      onClose();
    } catch {
      setErrorMessage("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <ResponsiveModal
      open={flight !== null}
      onClose={onClose}
      title={flight ? `${flight.flight_number} 설정 편집` : "항공권 설정 편집"}
      description={
        flight
          ? `${flight.label} · ${flight.departure_id} → ${flight.arrival_id} (${flight.departure_date})`
          : undefined
      }
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="h-10 px-4 rounded-xl border border-border bg-surface hover:bg-surface-subtle text-sm font-medium text-ink-secondary transition-colors cursor-pointer"
          >
            취소
          </button>
          <button
            type="submit"
            form="flight-edit-form"
            disabled={isSaving}
            className="h-10 px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>저장 중...</span>
              </>
            ) : (
              <span>저장</span>
            )}
          </button>
        </div>
      }
    >
      <form
        id="flight-edit-form"
        onSubmit={handleSubmit}
        className="space-y-4"
        noValidate
      >
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-rise-bg border border-rise-border px-3.5 py-2.5 text-xs font-medium text-rise-text"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="flight-booked-class"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              예약 운임 클래스 (예: L, R)
            </label>
            <input
              id="flight-booked-class"
              type="text"
              maxLength={10}
              value={bookedFareClass}
              onChange={(e) => setBookedFareClass(e.target.value)}
              placeholder="L"
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>

          <div>
            <label
              htmlFor="flight-booked-price"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              예약 당시 가격 (원, 선택)
            </label>
            <input
              id="flight-booked-price"
              type="number"
              inputMode="numeric"
              min={0}
              step={10000}
              value={bookedPrice}
              onChange={(e) => setBookedPrice(e.target.value)}
              placeholder="예: 1350000"
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="flight-target-price"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              목표가 (원)
            </label>
            <input
              id="flight-target-price"
              type="number"
              inputMode="numeric"
              min={0}
              step={10000}
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              placeholder="예: 1200000"
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>

          <div>
            <label
              htmlFor="flight-drop-threshold"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              하락 알림 기준 (원)
            </label>
            <input
              id="flight-drop-threshold"
              type="number"
              inputMode="numeric"
              min={0}
              step={10000}
              value={dropThreshold}
              onChange={(e) => setDropThreshold(e.target.value)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="flight-interval"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              자동 조회 주기
            </label>
            <select
              id="flight-interval"
              value={checkInterval}
              onChange={(e) =>
                setCheckInterval(Number(e.target.value) as FlightCheckIntervalHours)
              }
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            >
              <option value={12}>12시간마다 (하루 2회)</option>
              <option value={24}>24시간마다 (하루 1회)</option>
              <option value={48}>48시간마다 (이틀 1회)</option>
            </select>
          </div>

          <div className="flex items-end">
            <label className="w-full h-11 md:h-10 px-3 rounded-xl border border-border bg-surface-subtle flex items-center justify-between cursor-pointer">
              <span className="text-sm font-medium text-ink-primary">
                자동 조회 활성화
              </span>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 accent-brand rounded cursor-pointer"
              />
            </label>
          </div>
        </div>

        <div>
          <label
            htmlFor="flight-memo"
            className="block text-xs font-semibold text-ink-secondary mb-1.5"
          >
            메모
          </label>
          <textarea
            id="flight-memo"
            rows={3}
            maxLength={500}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="예약 번호, 발권 메모, 클래스 변경 기준 등을 기록해 두세요."
            className="w-full px-3 py-2.5 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand resize-none"
          />
        </div>
      </form>
    </ResponsiveModal>
  );
}
