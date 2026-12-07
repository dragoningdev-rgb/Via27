"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, Loader2, Trash2 } from "lucide-react";

import { ResponsiveModal } from "@/components/ui/ResponsiveModal";
import type {
  HotelCheckIntervalHours,
  HotelCity,
  HotelTracker,
  HotelWithSnapshots,
} from "@/types/database";

interface HotelEditModalProps {
  hotel: HotelWithSnapshots | null;
  onClose: () => void;
  onSaved: (updated: HotelTracker) => void;
  onDeleted: (hotelId: string) => void;
}

interface PatchResponse {
  hotel?: HotelTracker;
  message?: string;
}

function parseOptionalInt(value: string): number | null {
  const cleaned = value.replace(/,/g, "").trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed);
}

export function HotelEditModal({
  hotel,
  onClose,
  onSaved,
  onDeleted,
}: HotelEditModalProps) {
  const [city, setCity] = useState<HotelCity>("파리");
  const [customCityName, setCustomCityName] = useState("");
  const [name, setName] = useState("");
  const [checkInDate, setCheckInDate] = useState("");
  const [checkOutDate, setCheckOutDate] = useState("");
  const [adults, setAdults] = useState(2);
  const [bookedPrice, setBookedPrice] = useState("");
  const [targetPrice, setTargetPrice] = useState("");
  const [dropThreshold, setDropThreshold] = useState("30000");
  const [checkInterval, setCheckInterval] =
    useState<HotelCheckIntervalHours>(48);
  const [isActive, setIsActive] = useState(true);
  const [memo, setMemo] = useState("");

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!hotel) return;
    setCity(hotel.city);
    setCustomCityName(hotel.custom_city_name ?? "");
    setName(hotel.name);
    setCheckInDate(hotel.check_in_date);
    setCheckOutDate(hotel.check_out_date);
    setAdults(hotel.adults);
    setBookedPrice(
      hotel.booked_price_krw !== null ? String(hotel.booked_price_krw) : ""
    );
    setTargetPrice(
      hotel.target_price_krw !== null ? String(hotel.target_price_krw) : ""
    );
    setDropThreshold(String(hotel.alert_drop_threshold_krw));
    setCheckInterval(hotel.check_interval_hours);
    setIsActive(hotel.is_active);
    setMemo(hotel.memo ?? "");
    setConfirmDelete(false);
    setErrorMessage(null);
  }, [hotel]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hotel || isSaving || isDeleting) return;

    if (checkOutDate <= checkInDate) {
      setErrorMessage("체크아웃 날짜는 체크인 날짜보다 이후여야 합니다.");
      return;
    }

    const thresholdVal = parseOptionalInt(dropThreshold);
    if (thresholdVal === null) {
      setErrorMessage("하락 알림 기준 금액을 0 이상의 숫자로 입력해 주세요.");
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/hotels/${hotel.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city,
          custom_city_name:
            city === "기타" ? customCityName.trim() || null : null,
          name: name.trim(),
          check_in_date: checkInDate,
          check_out_date: checkOutDate,
          adults,
          booked_price_krw: parseOptionalInt(bookedPrice),
          target_price_krw: parseOptionalInt(targetPrice),
          alert_drop_threshold_krw: thresholdVal,
          check_interval_hours: checkInterval,
          is_active: isActive,
          memo: memo.trim() || null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as PatchResponse;
      if (!response.ok || !data.hotel) {
        setErrorMessage(data.message ?? "숙소 설정 저장에 실패했습니다.");
        return;
      }

      onSaved(data.hotel);
      onClose();
    } catch {
      setErrorMessage("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!hotel || isDeleting || isSaving) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    setIsDeleting(true);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/hotels/${hotel.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as {
          message?: string;
        };
        setErrorMessage(data.message ?? "숙소 삭제에 실패했습니다.");
        return;
      }

      onDeleted(hotel.id);
      onClose();
    } catch {
      setErrorMessage("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <ResponsiveModal
      open={hotel !== null}
      onClose={onClose}
      title="숙소 설정 편집"
      description={hotel ? hotel.name : undefined}
      footer={
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void handleDelete()}
            disabled={isSaving || isDeleting}
            className={`h-10 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
              confirmDelete
                ? "bg-rise-text text-white"
                : "border border-rise-border bg-rise-bg text-rise-text hover:bg-red-100"
            }`}
          >
            {isDeleting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{confirmDelete ? "정말 삭제하기" : "삭제"}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving || isDeleting}
              className="h-10 px-4 rounded-xl border border-border bg-surface hover:bg-surface-subtle text-sm font-medium text-ink-secondary transition-colors cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              form="hotel-edit-form"
              disabled={isSaving || isDeleting}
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
        </div>
      }
    >
      <form
        id="hotel-edit-form"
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
              htmlFor="edit-hotel-city"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              도시
            </label>
            <select
              id="edit-hotel-city"
              value={city}
              onChange={(e) => setCity(e.target.value as HotelCity)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            >
              <option value="나폴리">나폴리</option>
              <option value="안시">안시</option>
              <option value="파리">파리</option>
              <option value="기타">기타</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="edit-hotel-adults"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              성인 인원
            </label>
            <select
              id="edit-hotel-adults"
              value={adults}
              onChange={(e) => setAdults(Number(e.target.value))}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  성인 {n}명
                </option>
              ))}
            </select>
          </div>
        </div>

        {city === "기타" && (
          <div>
            <label
              htmlFor="edit-hotel-custom-city"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              도시 이름
            </label>
            <input
              id="edit-hotel-custom-city"
              type="text"
              maxLength={60}
              value={customCityName}
              onChange={(e) => setCustomCityName(e.target.value)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>
        )}

        <div>
          <label
            htmlFor="edit-hotel-name"
            className="block text-xs font-semibold text-ink-secondary mb-1.5"
          >
            숙소 이름
          </label>
          <input
            id="edit-hotel-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="edit-hotel-checkin"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              체크인
            </label>
            <input
              id="edit-hotel-checkin"
              type="date"
              value={checkInDate}
              onChange={(e) => setCheckInDate(e.target.value)}
              className="w-full h-11 md:h-10 px-2.5 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>
          <div>
            <label
              htmlFor="edit-hotel-checkout"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              체크아웃
            </label>
            <input
              id="edit-hotel-checkout"
              type="date"
              value={checkOutDate}
              onChange={(e) => setCheckOutDate(e.target.value)}
              className="w-full h-11 md:h-10 px-2.5 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="edit-hotel-target"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              목표가 (총액, 원)
            </label>
            <input
              id="edit-hotel-target"
              type="number"
              inputMode="numeric"
              min={0}
              step={10000}
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>

          <div>
            <label
              htmlFor="edit-hotel-booked"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              예약 당시 가격 (원, 선택)
            </label>
            <input
              id="edit-hotel-booked"
              type="number"
              inputMode="numeric"
              min={0}
              step={10000}
              value={bookedPrice}
              onChange={(e) => setBookedPrice(e.target.value)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="edit-hotel-threshold"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              하락 알림 기준 (원)
            </label>
            <input
              id="edit-hotel-threshold"
              type="number"
              inputMode="numeric"
              min={0}
              step={10000}
              value={dropThreshold}
              onChange={(e) => setDropThreshold(e.target.value)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>

          <div>
            <label
              htmlFor="edit-hotel-interval"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              자동 조회 주기
            </label>
            <select
              id="edit-hotel-interval"
              value={checkInterval}
              onChange={(e) =>
                setCheckInterval(
                  Number(e.target.value) as HotelCheckIntervalHours
                )
              }
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            >
              <option value={48}>48시간마다 (이틀 1회)</option>
              <option value={24}>24시간마다 (하루 1회)</option>
            </select>
          </div>
        </div>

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

        <div>
          <label
            htmlFor="edit-hotel-memo"
            className="block text-xs font-semibold text-ink-secondary mb-1.5"
          >
            메모
          </label>
          <textarea
            id="edit-hotel-memo"
            rows={3}
            maxLength={500}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand resize-none"
          />
        </div>
      </form>
    </ResponsiveModal>
  );
}
