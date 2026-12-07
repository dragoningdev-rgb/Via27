"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Loader2,
  Search,
  Star,
} from "lucide-react";

import { dispatchQuotaUpdated } from "@/components/layout/TopHeader";
import { ResponsiveModal } from "@/components/ui/ResponsiveModal";
import { diffCalendarDays, formatKrw } from "@/lib/format";
import type {
  HotelCandidate,
  HotelCheckIntervalHours,
  HotelCity,
  HotelTracker,
  QuotaStatus,
} from "@/types/database";

interface HotelWizardModalProps {
  open: boolean;
  defaultCity?: HotelCity;
  onClose: () => void;
  onCreated: (hotel: HotelTracker) => void;
}

interface SearchResponse {
  candidates?: HotelCandidate[];
  quota?: QuotaStatus;
  message?: string;
}

interface CreateResponse {
  hotel?: HotelTracker;
  message?: string;
}

const CITY_DEFAULT_DATES: Record<
  HotelCity,
  { checkIn: string; checkOut: string; placeholder: string }
> = {
  나폴리: {
    checkIn: "2027-05-28",
    checkOut: "2027-05-29",
    placeholder: "예: Grand Hotel Vesuvio",
  },
  안시: {
    checkIn: "2027-06-05",
    checkOut: "2027-06-07",
    placeholder: "예: Impérial Palace",
  },
  파리: {
    checkIn: "2027-06-11",
    checkOut: "2027-06-13",
    placeholder: "예: Hôtel Le Walt",
  },
  기타: {
    checkIn: "2027-05-28",
    checkOut: "2027-05-29",
    placeholder: "예: 도시명 + 숙소 이름",
  },
};

function parseOptionalInt(value: string): number | null {
  const cleaned = value.replace(/,/g, "").trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed);
}

export function HotelWizardModal({
  open,
  defaultCity = "파리",
  onClose,
  onCreated,
}: HotelWizardModalProps) {
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1 state
  const [city, setCity] = useState<HotelCity>(defaultCity);
  const [customCityName, setCustomCityName] = useState("");
  const [query, setQuery] = useState("");
  const [checkInDate, setCheckInDate] = useState(
    CITY_DEFAULT_DATES[defaultCity].checkIn
  );
  const [checkOutDate, setCheckOutDate] = useState(
    CITY_DEFAULT_DATES[defaultCity].checkOut
  );
  const [adults, setAdults] = useState(2);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [candidates, setCandidates] = useState<HotelCandidate[]>([]);

  // Step 2 state
  const [selected, setSelected] = useState<HotelCandidate | null>(null);
  const [targetPrice, setTargetPrice] = useState("");
  const [bookedPrice, setBookedPrice] = useState("");
  const [dropThreshold, setDropThreshold] = useState("30000");
  const [checkInterval, setCheckInterval] =
    useState<HotelCheckIntervalHours>(48);
  const [memo, setMemo] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCity(defaultCity);
    setCheckInDate(CITY_DEFAULT_DATES[defaultCity].checkIn);
    setCheckOutDate(CITY_DEFAULT_DATES[defaultCity].checkOut);
  }, [open, defaultCity]);

  function resetAndClose() {
    setStep(1);
    setSelected(null);
    setCandidates([]);
    setHasSearched(false);
    setQuery("");
    setCustomCityName("");
    setTargetPrice("");
    setBookedPrice("");
    setDropThreshold("30000");
    setCheckInterval(48);
    setMemo("");
    setErrorMessage(null);
    onClose();
  }

  function handleCityChange(nextCity: HotelCity) {
    setCity(nextCity);
    setCheckInDate(CITY_DEFAULT_DATES[nextCity].checkIn);
    setCheckOutDate(CITY_DEFAULT_DATES[nextCity].checkOut);
    setErrorMessage(null);
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSearching) return;

    if (query.trim().length < 2) {
      setErrorMessage("숙소 이름 또는 키워드를 2자 이상 입력해 주세요.");
      return;
    }
    if (checkOutDate <= checkInDate) {
      setErrorMessage("체크아웃 날짜는 체크인 날짜보다 이후여야 합니다.");
      return;
    }

    setIsSearching(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/hotels/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city,
          query: query.trim(),
          check_in_date: checkInDate,
          check_out_date: checkOutDate,
          adults,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as SearchResponse;
      if (data.quota) {
        dispatchQuotaUpdated(data.quota);
      }

      if (!response.ok) {
        setErrorMessage(data.message ?? "숙소 검색에 실패했습니다.");
        return;
      }

      setCandidates(data.candidates ?? []);
      setHasSearched(true);
    } catch {
      setErrorMessage("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsSearching(false);
    }
  }

  function handleSelectCandidate(candidate: HotelCandidate) {
    setSelected(candidate);
    setErrorMessage(null);
    if (candidate.price_total_krw !== null) {
      const suggestedTarget = Math.max(
        0,
        Math.round((candidate.price_total_krw * 0.9) / 10000) * 10000
      );
      setTargetPrice(String(suggestedTarget));
    } else {
      setTargetPrice("");
    }
    setStep(2);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || isSaving) return;

    const thresholdVal = parseOptionalInt(dropThreshold);
    if (thresholdVal === null) {
      setErrorMessage("하락 알림 기준 금액을 0 이상의 숫자로 입력해 주세요.");
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/hotels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city,
          custom_city_name:
            city === "기타" ? customCityName.trim() || null : null,
          name: selected.name,
          property_token: selected.property_token,
          check_in_date: checkInDate,
          check_out_date: checkOutDate,
          adults,
          thumbnail_url: selected.thumbnail_url,
          star_rating: selected.star_rating,
          review_score: selected.review_score,
          review_count: selected.review_count,
          initial_price_krw: selected.price_total_krw,
          booked_price_krw: parseOptionalInt(bookedPrice),
          target_price_krw: parseOptionalInt(targetPrice),
          alert_drop_threshold_krw: thresholdVal,
          check_interval_hours: checkInterval,
          memo: memo.trim() || null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as CreateResponse;
      if (!response.ok || !data.hotel) {
        setErrorMessage(data.message ?? "숙소 등록에 실패했습니다.");
        return;
      }

      onCreated(data.hotel);
      resetAndClose();
    } catch {
      setErrorMessage("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsSaving(false);
    }
  }

  const nights = Math.max(1, diffCalendarDays(checkInDate, checkOutDate));

  return (
    <ResponsiveModal
      open={open}
      onClose={resetAndClose}
      title={step === 1 ? "숙소 추가 (1/2 · 숙소 검색)" : "숙소 추가 (2/2 · 알림 설정)"}
      description={
        step === 1
          ? "Google Hotels에서 정확한 숙소를 선택하면 property_token으로 고정 추적합니다. (검색 1회 차감)"
          : "목표가와 조회 주기를 설정한 뒤 워치리스트에 추가합니다."
      }
      footer={
        step === 2 ? (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setErrorMessage(null);
              }}
              disabled={isSaving}
              className="h-10 px-3.5 rounded-xl border border-border bg-surface hover:bg-surface-subtle text-sm font-medium text-ink-secondary inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>이전</span>
            </button>
            <button
              type="submit"
              form="hotel-wizard-save-form"
              disabled={isSaving}
              className="h-10 px-5 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>등록 중...</span>
                </>
              ) : (
                <span>워치리스트에 추가</span>
              )}
            </button>
          </div>
        ) : undefined
      }
    >
      {errorMessage && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-xl bg-rise-bg border border-rise-border px-3.5 py-2.5 text-xs font-medium text-rise-text"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {step === 1 ? (
        <div className="space-y-4">
          <form onSubmit={handleSearch} className="space-y-3.5" noValidate>
            {/* City selector */}
            <div>
              <span className="block text-xs font-semibold text-ink-secondary mb-1.5">
                도시
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {(["나폴리", "안시", "파리", "기타"] as HotelCity[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => handleCityChange(c)}
                    className={`h-9 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      city === c
                        ? "bg-brand text-white"
                        : "bg-surface-subtle text-ink-secondary hover:text-ink-primary border border-border"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {city === "기타" && (
              <div>
                <label
                  htmlFor="wizard-custom-city"
                  className="block text-xs font-semibold text-ink-secondary mb-1.5"
                >
                  도시 이름 (선택)
                </label>
                <input
                  id="wizard-custom-city"
                  type="text"
                  maxLength={60}
                  value={customCityName}
                  onChange={(e) => setCustomCityName(e.target.value)}
                  placeholder="예: 인터라켄, 피렌체"
                  className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
                />
              </div>
            )}

            {/* Query */}
            <div>
              <label
                htmlFor="wizard-hotel-query"
                className="block text-xs font-semibold text-ink-secondary mb-1.5"
              >
                숙소 이름 검색
              </label>
              <input
                id="wizard-hotel-query"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={CITY_DEFAULT_DATES[city].placeholder}
                className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
              />
            </div>

            {/* Dates + Adults */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div>
                <label
                  htmlFor="wizard-checkin"
                  className="block text-xs font-semibold text-ink-secondary mb-1.5"
                >
                  체크인
                </label>
                <input
                  id="wizard-checkin"
                  type="date"
                  value={checkInDate}
                  onChange={(e) => setCheckInDate(e.target.value)}
                  className="w-full h-11 md:h-10 px-2.5 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
                />
              </div>
              <div>
                <label
                  htmlFor="wizard-checkout"
                  className="block text-xs font-semibold text-ink-secondary mb-1.5"
                >
                  체크아웃
                </label>
                <input
                  id="wizard-checkout"
                  type="date"
                  value={checkOutDate}
                  onChange={(e) => setCheckOutDate(e.target.value)}
                  className="w-full h-11 md:h-10 px-2.5 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
                />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label
                  htmlFor="wizard-adults"
                  className="block text-xs font-semibold text-ink-secondary mb-1.5"
                >
                  성인 인원
                </label>
                <select
                  id="wizard-adults"
                  value={adults}
                  onChange={(e) => setAdults(Number(e.target.value))}
                  className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
                >
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      성인 {n}명
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSearching}
              className="w-full h-11 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {isSearching ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Google Hotels 검색 중...</span>
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" aria-hidden="true" />
                  <span>숙소 검색 ({nights}박 · API 1회)</span>
                </>
              )}
            </button>
          </form>

          {/* Search Candidates */}
          {hasSearched && (
            <div className="pt-2 border-t border-border space-y-2">
              <p className="text-xs font-semibold text-ink-secondary num">
                검색 결과 {candidates.length}건 — 추적할 숙소를 선택해 주세요
              </p>

              {candidates.length === 0 ? (
                <div className="rounded-xl bg-surface-subtle border border-border/70 p-4 text-center text-xs text-ink-muted">
                  일치하는 숙소를 찾지 못했습니다. 영문 호텔명 또는 도시명을 포함해 다시 검색해 보세요.
                </div>
              ) : (
                <div className="space-y-2 max-h-[320px] overflow-y-auto pr-0.5">
                  {candidates.map((candidate) => (
                    <button
                      key={candidate.property_token}
                      type="button"
                      onClick={() => handleSelectCandidate(candidate)}
                      className="w-full text-left rounded-xl border border-border bg-surface hover:border-brand hover:bg-brand-soft/40 p-3 flex items-center gap-3 transition-colors cursor-pointer"
                    >
                      <div className="w-14 h-14 rounded-lg bg-surface-subtle border border-border/80 overflow-hidden shrink-0 flex items-center justify-center">
                        {candidate.thumbnail_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={candidate.thumbnail_url}
                            alt={candidate.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Building2
                            className="w-5 h-5 text-ink-muted"
                            aria-hidden="true"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink-primary truncate">
                          {candidate.name}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-secondary num">
                          {candidate.star_rating && (
                            <span>{candidate.star_rating}</span>
                          )}
                          {candidate.review_score !== null && (
                            <span className="inline-flex items-center gap-0.5">
                              <Star
                                className="w-3 h-3 fill-amber-400 text-amber-400"
                                aria-hidden="true"
                              />
                              {candidate.review_score.toFixed(1)}
                              {candidate.review_count !== null &&
                                ` (${candidate.review_count.toLocaleString("ko-KR")})`}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0 num">
                        <p className="text-sm font-bold text-ink-primary">
                          {candidate.price_total_krw !== null
                            ? formatKrw(candidate.price_total_krw)
                            : "가격 미표시"}
                        </p>
                        {candidate.price_per_night_krw !== null && (
                          <p className="text-[11px] text-ink-muted">
                            1박 {formatKrw(candidate.price_per_night_krw)}
                          </p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : selected ? (
        <form
          id="hotel-wizard-save-form"
          onSubmit={handleSave}
          className="space-y-4"
          noValidate
        >
          {/* Selected property preview */}
          <div className="rounded-xl bg-surface-subtle border border-border/80 p-3 flex items-center gap-3">
            <div className="w-14 h-14 rounded-lg bg-surface border border-border overflow-hidden shrink-0 flex items-center justify-center">
              {selected.thumbnail_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={selected.thumbnail_url}
                  alt={selected.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Building2 className="w-5 h-5 text-ink-muted" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink-primary truncate">
                {selected.name}
              </p>
              <p className="text-xs text-ink-secondary num mt-0.5">
                {city === "기타" && customCityName ? customCityName : city} ·{" "}
                {checkInDate} ~ {checkOutDate} ({nights}박 · 성인 {adults}명)
              </p>
              {selected.price_total_krw !== null && (
                <p className="text-xs font-semibold text-brand num mt-0.5">
                  검색 시점 참고가: {formatKrw(selected.price_total_krw)}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="wizard-target-price"
                className="block text-xs font-semibold text-ink-secondary mb-1.5"
              >
                목표가 (총액, 원)
              </label>
              <input
                id="wizard-target-price"
                type="number"
                inputMode="numeric"
                min={0}
                step={10000}
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                placeholder="예: 1800000"
                className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
              />
            </div>

            <div>
              <label
                htmlFor="wizard-booked-price"
                className="block text-xs font-semibold text-ink-secondary mb-1.5"
              >
                이미 예약한 가격 (원, 선택)
              </label>
              <input
                id="wizard-booked-price"
                type="number"
                inputMode="numeric"
                min={0}
                step={10000}
                value={bookedPrice}
                onChange={(e) => setBookedPrice(e.target.value)}
                placeholder="무료취소 예약 시 입력"
                className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="wizard-drop-threshold"
                className="block text-xs font-semibold text-ink-secondary mb-1.5"
              >
                하락 알림 기준 (원)
              </label>
              <input
                id="wizard-drop-threshold"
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
                htmlFor="wizard-interval"
                className="block text-xs font-semibold text-ink-secondary mb-1.5"
              >
                자동 조회 주기
              </label>
              <select
                id="wizard-interval"
                value={checkInterval}
                onChange={(e) =>
                  setCheckInterval(
                    Number(e.target.value) as HotelCheckIntervalHours
                  )
                }
                className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
              >
                <option value={48}>48시간마다 (이틀 1회 · 권장)</option>
                <option value={24}>24시간마다 (하루 1회)</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="wizard-memo"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              메모
            </label>
            <textarea
              id="wizard-memo"
              rows={2}
              maxLength={500}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="조식 포함 여부, 무료취소 기한, 룸 타입 등을 메모해 두세요."
              className="w-full px-3 py-2.5 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand resize-none"
            />
          </div>
        </form>
      ) : null}
    </ResponsiveModal>
  );
}
