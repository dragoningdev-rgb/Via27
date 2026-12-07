"use client";

import { useMemo, useState } from "react";
import { Calculator, Check, Mountain, Sparkles } from "lucide-react";

import { formatKrw } from "@/lib/format";

interface SwissLegItem {
  id: string;
  label: string;
  detail: string;
  fullPriceChf: number;
  stpExtraChf: number;
  halfFarePriceChf: number;
  stpNote: string;
  halfFareNote: string;
  defaultChecked: boolean;
}

const STP_4DAY_BASE_CHF = 295; // Swiss Travel Pass 4 consecutive days (2nd class)
const HALF_FARE_BASE_CHF = 120; // Swiss Half Fare Card (1 month)

const SWISS_LEGS: SwissLegItem[] = [
  {
    id: "jungfraujoch",
    label: "융프라우요흐 (Jungfraujoch) 왕복",
    detail: "그린델발트 터미널 ↔ 융프라우요흐 정상 (아이거 익스프레스)",
    fullPriceChf: 220,
    stpExtraChf: 165, // STP gives 25% off above Grindelwald/Wengen
    halfFarePriceChf: 110, // Half Fare gives 50% off
    stpNote: "25% 할인 적용",
    halfFareNote: "50% 할인 적용",
    defaultChecked: true,
  },
  {
    id: "first",
    label: "피르스트 (First) 곤돌라 + 액티비티",
    detail: "그린델발트 ↔ 피르스트 왕복 곤돌라 + 플라이어/카트 1종",
    fullPriceChf: 103, // 72 gondola + 31 activity
    stpExtraChf: 67, // 36 (50% gondola) + 31 (activity)
    halfFarePriceChf: 67, // 36 (50% gondola) + 31 (activity)
    stpNote: "곤돌라 50% 할인",
    halfFareNote: "곤돌라 50% 할인",
    defaultChecked: true,
  },
  {
    id: "mannlichen",
    label: "멘리헨 (Männlichen) 로프웨이",
    detail: "그린델발트 터미널 ↔ 멘리헨 전망대 왕복",
    fullPriceChf: 68,
    stpExtraChf: 34,
    halfFarePriceChf: 34,
    stpNote: "50% 할인 적용",
    halfFareNote: "50% 할인 적용",
    defaultChecked: true,
  },
  {
    id: "lake_cruise",
    label: "브리엔츠 / 툰 호수 유람선",
    detail: "인터라켄 출발 호수 유람선 왕복 (2등석)",
    fullPriceChf: 78,
    stpExtraChf: 0,
    halfFarePriceChf: 39,
    stpNote: "전액 무료 탑승",
    halfFareNote: "50% 할인 적용",
    defaultChecked: true,
  },
  {
    id: "inbound_rail",
    label: "바젤 / 취리히 → 그린델발트 이동 구간권",
    detail: "스위스 입국역 → 인터라켄 오스트 → 그린델발트 SBB 열차",
    fullPriceChf: 84,
    stpExtraChf: 0,
    halfFarePriceChf: 42,
    stpNote: "전액 무료 탑승",
    halfFareNote: "50% 할인 적용",
    defaultChecked: true,
  },
  {
    id: "outbound_rail",
    label: "그린델발트 → 프랑스 국경 이동 구간권",
    detail: "그린델발트 → 제네바 / 바젤 국경역 SBB 열차",
    fullPriceChf: 84,
    stpExtraChf: 0,
    halfFarePriceChf: 42,
    stpNote: "전액 무료 탑승",
    halfFareNote: "50% 할인 적용",
    defaultChecked: true,
  },
];

function formatChf(amount: number): string {
  return `${Math.round(amount).toLocaleString("ko-KR")} CHF`;
}

export function PassesClient() {
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(SWISS_LEGS.map((leg) => [leg.id, leg.defaultChecked]))
  );
  const [travelers, setTravelers] = useState<1 | 2>(2);
  const [chfRate, setChfRate] = useState<number>(1620);

  function toggleLeg(id: string) {
    setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const calculation = useMemo(() => {
    const activeLegs = SWISS_LEGS.filter((leg) => selectedIds[leg.id]);

    const stpExtraPerPerson = activeLegs.reduce(
      (sum, leg) => sum + leg.stpExtraChf,
      0
    );
    const stpTotalPerPersonChf = STP_4DAY_BASE_CHF + stpExtraPerPerson;

    const halfFareTicketsPerPerson = activeLegs.reduce(
      (sum, leg) => sum + leg.halfFarePriceChf,
      0
    );
    const halfFareTotalPerPersonChf =
      HALF_FARE_BASE_CHF + halfFareTicketsPerPerson;

    const stpTotalChf = stpTotalPerPersonChf * travelers;
    const halfFareTotalChf = halfFareTotalPerPersonChf * travelers;

    const stpTotalKrw = Math.round(stpTotalChf * chfRate);
    const halfFareTotalKrw = Math.round(halfFareTotalChf * chfRate);

    const diffKrw = Math.abs(stpTotalKrw - halfFareTotalKrw);
    const diffChf = Math.abs(stpTotalChf - halfFareTotalChf);
    const winner: "half_fare" | "stp" | "tie" =
      halfFareTotalChf < stpTotalChf
        ? "half_fare"
        : stpTotalChf < halfFareTotalChf
          ? "stp"
          : "tie";

    return {
      activeLegs,
      stpExtraPerPerson,
      stpTotalChf,
      stpTotalKrw,
      halfFareTicketsPerPerson,
      halfFareTotalChf,
      halfFareTotalKrw,
      diffChf,
      diffKrw,
      winner,
    };
  }, [selectedIds, travelers, chfRate]);

  return (
    <div className="space-y-5">
      {/* Header + Controls */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-ink-muted">
            그린델발트 4박 기준 · 스위스 트래블 패스 vs 반액카드 실시간 비교
          </p>
          <h1 className="text-xl font-bold text-ink-primary mt-0.5">
            스위스 교통패스 계산기
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="인원 선택"
            className="inline-flex items-center rounded-xl bg-surface-subtle p-1 border border-border"
          >
            <button
              type="button"
              onClick={() => setTravelers(1)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                travelers === 1
                  ? "bg-surface text-brand shadow-xs"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              1인 기준
            </button>
            <button
              type="button"
              onClick={() => setTravelers(2)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                travelers === 2
                  ? "bg-surface text-brand shadow-xs"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              2인 합산
            </button>
          </div>

          <label className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border border-border bg-surface text-xs font-medium text-ink-secondary">
            <span>환율</span>
            <input
              type="number"
              inputMode="numeric"
              min={1000}
              max={2500}
              step={10}
              value={chfRate}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n) && n > 0) setChfRate(n);
              }}
              className="w-16 text-right font-semibold text-ink-primary text-base md:text-xs num focus:outline-none"
            />
            <span className="text-ink-muted">원/CHF</span>
          </label>
        </div>
      </div>

      {/* Verdict Banner */}
      <section className="rounded-2xl bg-drop-bg border border-drop-border p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-surface border border-drop-border flex items-center justify-center text-drop-text shrink-0">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold text-drop-text">
              손익분기점 분석 결과 ({travelers}인 기준 · {calculation.activeLegs.length}개 구간 선택)
            </p>
            <h2 className="mt-0.5 text-base md:text-lg font-bold text-ink-primary">
              {calculation.winner === "half_fare" ? (
                <>
                  현재 선택한 일정은{" "}
                  <span className="text-drop-text">반액카드 조합</span>이 약{" "}
                  <span className="text-drop-text num">
                    {formatKrw(calculation.diffKrw)}
                  </span>{" "}
                  더 유리합니다!
                </>
              ) : calculation.winner === "stp" ? (
                <>
                  현재 선택한 일정은{" "}
                  <span className="text-brand">스위스 트래블 패스(4일)</span>가 약{" "}
                  <span className="text-brand num">
                    {formatKrw(calculation.diffKrw)}
                  </span>{" "}
                  더 유리합니다!
                </>
              ) : (
                "두 옵션의 예상 총액이 동일합니다."
              )}
            </h2>
          </div>
        </div>

        <span className="text-xs font-semibold text-drop-text bg-surface border border-drop-border px-3 py-1.5 rounded-full self-start sm:self-center shrink-0 num">
          절약액 ≈ {formatChf(calculation.diffChf)}
        </span>
      </section>

      {/* Main Split: Left Checkboxes, Right Comparison Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* Itinerary Selector */}
        <section className="lg:col-span-3 rounded-2xl bg-surface border border-border p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <Mountain className="w-4 h-4 text-brand" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink-primary">
              스위스 일정 구간 선택 (체크박스)
            </h2>
          </div>

          <div className="space-y-2.5">
            {SWISS_LEGS.map((leg) => {
              const checked = Boolean(selectedIds[leg.id]);
              return (
                <button
                  key={leg.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => toggleLeg(leg.id)}
                  className={`w-full text-left rounded-xl border p-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                    checked
                      ? "bg-brand-soft/45 border-atl-border"
                      : "bg-surface border-border hover:bg-surface-subtle"
                  }`}
                >
                  <span
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      checked
                        ? "bg-brand border-brand text-white"
                        : "bg-surface border-border-strong"
                    }`}
                  >
                    {checked && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-ink-primary">
                        {leg.label}
                      </span>
                      <span className="text-xs font-medium text-ink-muted num">
                        정가 {formatChf(leg.fullPriceChf)}
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary mt-0.5">
                      {leg.detail}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] num">
                      <span className="px-2 py-0.5 rounded bg-surface border border-border text-ink-secondary">
                        STP: {leg.stpExtraChf === 0 ? "무료" : formatChf(leg.stpExtraChf)}{" "}
                        ({leg.stpNote})
                      </span>
                      <span className="px-2 py-0.5 rounded bg-surface border border-border text-ink-secondary">
                        반액: {formatChf(leg.halfFarePriceChf)} ({leg.halfFareNote})
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Side-by-Side Comparison Cards */}
        <section className="lg:col-span-2 space-y-4">
          {/* Option 1: Swiss Travel Pass */}
          <div
            className={`rounded-2xl bg-surface border p-5 space-y-3 ${
              calculation.winner === "stp"
                ? "border-brand ring-1 ring-brand/30"
                : "border-border"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-ink-muted">Option 1</p>
                <h3 className="text-base font-bold text-ink-primary">
                  스위스 트래블 패스 (연속 4일)
                </h3>
              </div>
              {calculation.winner === "stp" && (
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-brand-soft text-brand border border-atl-border">
                  추천
                </span>
              )}
            </div>

            <div className="space-y-0.5">
              <p className="text-2xl font-bold text-ink-primary num">
                {formatKrw(calculation.stpTotalKrw)}
              </p>
              <p className="text-xs font-semibold text-ink-secondary num">
                {formatChf(calculation.stpTotalChf)} ({travelers}인 합계)
              </p>
            </div>

            <div className="rounded-xl bg-surface-subtle border border-border/70 p-3 space-y-1.5 text-xs num">
              <div className="flex items-center justify-between">
                <span className="text-ink-secondary">패스 기본가 (4일 × {travelers}인)</span>
                <span className="font-semibold text-ink-primary">
                  {formatChf(STP_4DAY_BASE_CHF * travelers)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-secondary">산악 구간 추가금</span>
                <span className="font-semibold text-ink-primary">
                  {formatChf(calculation.stpExtraPerPerson * travelers)}
                </span>
              </div>
            </div>
          </div>

          {/* Option 2: Half Fare Card */}
          <div
            className={`rounded-2xl bg-surface border p-5 space-y-3 ${
              calculation.winner === "half_fare"
                ? "border-drop-text ring-1 ring-drop-border"
                : "border-border"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-ink-muted">Option 2</p>
                <h3 className="text-base font-bold text-ink-primary">
                  스위스 반액 카드 + 50% 구간권
                </h3>
              </div>
              {calculation.winner === "half_fare" && (
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-drop-bg text-drop-text border border-drop-border">
                  추천
                </span>
              )}
            </div>

            <div className="space-y-0.5">
              <p className="text-2xl font-bold text-ink-primary num">
                {formatKrw(calculation.halfFareTotalKrw)}
              </p>
              <p className="text-xs font-semibold text-ink-secondary num">
                {formatChf(calculation.halfFareTotalChf)} ({travelers}인 합계)
              </p>
            </div>

            <div className="rounded-xl bg-surface-subtle border border-border/70 p-3 space-y-1.5 text-xs num">
              <div className="flex items-center justify-between">
                <span className="text-ink-secondary">반액카드 기본가 (120 CHF × {travelers}인)</span>
                <span className="font-semibold text-ink-primary">
                  {formatChf(HALF_FARE_BASE_CHF * travelers)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-secondary">50% 할인 개별 티켓 합산</span>
                <span className="font-semibold text-ink-primary">
                  {formatChf(calculation.halfFareTicketsPerPerson * travelers)}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-surface-subtle border border-border/70 p-3.5 text-[11px] text-ink-muted leading-relaxed flex items-start gap-2">
            <Calculator className="w-4 h-4 shrink-0 mt-0.5 text-ink-muted" aria-hidden="true" />
            <span>
              장거리 이동이 많은 날은 SBB 세이버 데이패스(Saver Day Pass, 조기 예매 시 약 29~52 CHF)를 반액카드와 조합하면 추가 절약이 가능합니다.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
