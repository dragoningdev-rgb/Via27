"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Loader2, Save } from "lucide-react";

import type { AppSettings } from "@/types/database";

interface GlobalSettingsFormProps {
  settings: AppSettings;
  onUpdated: (settings: AppSettings) => void;
}

export function GlobalSettingsForm({
  settings,
  onUpdated,
}: GlobalSettingsFormProps) {
  const [freeCancelDeadline, setFreeCancelDeadline] = useState(
    settings.free_cancel_deadline
  );
  const [tripStartDate, setTripStartDate] = useState(settings.trip_start_date);
  const [monthlyQuotaLimit, setMonthlyQuotaLimit] = useState(
    String(settings.monthly_quota_limit)
  );
  const [quotaReserveManual, setQuotaReserveManual] = useState(
    String(settings.quota_reserve_manual)
  );
  const [flightThreshold, setFlightThreshold] = useState(
    String(settings.default_flight_drop_threshold_krw)
  );
  const [hotelThreshold, setHotelThreshold] = useState(
    String(settings.default_hotel_drop_threshold_krw)
  );
  const [atlMinDiff, setAtlMinDiff] = useState(
    String(settings.all_time_low_min_diff_krw)
  );
  const [telegramEnabled, setTelegramEnabled] = useState(
    settings.telegram_alerts_enabled
  );

  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    const limitNum = Number(monthlyQuotaLimit);
    const reserveNum = Number(quotaReserveManual);
    const flightNum = Number(flightThreshold);
    const hotelNum = Number(hotelThreshold);
    const atlNum = Number(atlMinDiff);

    if (
      !Number.isFinite(limitNum) ||
      limitNum < 10 ||
      !Number.isFinite(reserveNum) ||
      reserveNum < 0 ||
      !Number.isFinite(flightNum) ||
      flightNum < 0 ||
      !Number.isFinite(hotelNum) ||
      hotelNum < 0 ||
      !Number.isFinite(atlNum) ||
      atlNum < 0
    ) {
      setFeedback({
        type: "error",
        text: "숫자 입력 값이 올바르지 않습니다.",
      });
      return;
    }

    setIsSaving(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          free_cancel_deadline: freeCancelDeadline,
          trip_start_date: tripStartDate,
          monthly_quota_limit: Math.round(limitNum),
          quota_reserve_manual: Math.round(reserveNum),
          default_flight_drop_threshold_krw: Math.round(flightNum),
          default_hotel_drop_threshold_krw: Math.round(hotelNum),
          all_time_low_min_diff_krw: Math.round(atlNum),
          telegram_alerts_enabled: telegramEnabled,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        settings?: AppSettings;
        message?: string;
      };

      if (!response.ok || !data.settings) {
        setFeedback({
          type: "error",
          text: data.message ?? "전역 설정 저장에 실패했습니다.",
        });
        return;
      }

      onUpdated(data.settings);
      setFeedback({
        type: "success",
        text: "전역 설정이 저장되었습니다.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "네트워크 오류가 발생했습니다.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="rounded-2xl bg-surface border border-border p-5 space-y-4">
      <div>
        <h2 className="text-sm font-semibold text-ink-primary">전역 모니터링 설정</h2>
        <p className="text-xs text-ink-muted mt-0.5">
          무료취소 마감일, 월간 API 한도, 알림 기본 기준을 관리합니다.
        </p>
      </div>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            feedback.type === "error"
              ? "bg-rise-bg border-rise-border text-rise-text"
              : "bg-drop-bg border-drop-border text-drop-text"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertCircle
              className="w-4 h-4 shrink-0 mt-0.5"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2
              className="w-4 h-4 shrink-0 mt-0.5"
              aria-hidden="true"
            />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label
              htmlFor="settings-cancel-deadline"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              무료취소 마감일
            </label>
            <input
              id="settings-cancel-deadline"
              type="date"
              value={freeCancelDeadline}
              onChange={(e) => setFreeCancelDeadline(e.target.value)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>

          <div>
            <label
              htmlFor="settings-trip-start"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              여행 출발일
            </label>
            <input
              id="settings-trip-start"
              type="date"
              value={tripStartDate}
              onChange={(e) => setTripStartDate(e.target.value)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>

          <div>
            <label
              htmlFor="settings-quota-limit"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              월간 API 한도 (회)
            </label>
            <input
              id="settings-quota-limit"
              type="number"
              inputMode="numeric"
              min={10}
              max={10000}
              value={monthlyQuotaLimit}
              onChange={(e) => setMonthlyQuotaLimit(e.target.value)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>

          <div>
            <label
              htmlFor="settings-quota-reserve"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              수동 조회 예약분 (회)
            </label>
            <input
              id="settings-quota-reserve"
              type="number"
              inputMode="numeric"
              min={0}
              max={1000}
              value={quotaReserveManual}
              onChange={(e) => setQuotaReserveManual(e.target.value)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label
              htmlFor="settings-flight-threshold"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              항공권 기본 하락 알림 (원)
            </label>
            <input
              id="settings-flight-threshold"
              type="number"
              inputMode="numeric"
              min={0}
              step={10000}
              value={flightThreshold}
              onChange={(e) => setFlightThreshold(e.target.value)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>

          <div>
            <label
              htmlFor="settings-hotel-threshold"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              숙소 기본 하락 알림 (원)
            </label>
            <input
              id="settings-hotel-threshold"
              type="number"
              inputMode="numeric"
              min={0}
              step={10000}
              value={hotelThreshold}
              onChange={(e) => setHotelThreshold(e.target.value)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>

          <div>
            <label
              htmlFor="settings-atl-diff"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              최저가 갱신 최소 차이 (원)
            </label>
            <input
              id="settings-atl-diff"
              type="number"
              inputMode="numeric"
              min={0}
              step={5000}
              value={atlMinDiff}
              onChange={(e) => setAtlMinDiff(e.target.value)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border/70">
          <label className="inline-flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={telegramEnabled}
              onChange={(e) => setTelegramEnabled(e.target.checked)}
              className="w-4 h-4 accent-brand rounded cursor-pointer"
            />
            <span className="text-sm font-medium text-ink-primary">
              텔레그램 자동 푸시 알림 활성화
            </span>
          </label>

          <button
            type="submit"
            disabled={isSaving}
            className="h-10 px-5 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>저장 중...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>설정 저장</span>
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
