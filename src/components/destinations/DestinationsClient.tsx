"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Camera,
  CloudSun,
  ExternalLink,
  Info,
} from "lucide-react";

interface RiskTag {
  label: string;
  detail: string;
  severity: "high" | "medium" | "info";
}

interface TripDayRisk {
  date: string; // YYYY-MM-DD
  shortDate: string; // M/D
  weekdayKo: string;
  risks: RiskTag[];
}

interface WebcamItem {
  id: string;
  region: string;
  title: string;
  elevation: string;
  description: string;
  url: string;
}

const WEEKDAYS_KO = ["일", "월", "화", "수", "목", "금", "토"] as const;

const WEBCAMS: WebcamItem[] = [
  {
    id: "first",
    region: "스위스 · 그린델발트",
    title: "Grindelwald First Webcams",
    elevation: "2,168m",
    description:
      "피르스트 정상 클리프워크와 바흐알프제 하이킹 출발 전 구름·바람 확인",
    url: "https://www.jungfrau.ch/en-gb/live/webcams/#webcam-grindelwald-first",
  },
  {
    id: "jungfraujoch",
    region: "스위스 · 융프라우",
    title: "Jungfraujoch Sphinx Observatory",
    elevation: "3,571m",
    description:
      "융프라우요흐 스핑크스 전망대 & 알레치 빙하 실시간 시야 확인 (고가 발권 전 필수)",
    url: "https://www.jungfrau.ch/en-gb/live/webcams/#webcam-jungfraujoch-top-of-europe",
  },
  {
    id: "mannlichen",
    region: "스위스 · 그린델발트",
    title: "Männlichen Panorama",
    elevation: "2,222m",
    description:
      "아이거·묀히·융프라우 3봉 파노라마 & 클라이네 샤이덱 트레킹 코스 시야 확인",
    url: "https://www.maennlichen.ch/en/summer/inform/webcams.html",
  },
  {
    id: "annecy",
    region: "프랑스 · 안시",
    title: "Annecy Lake & Old Town Live Cam",
    elevation: "447m",
    description:
      "안시 호수 윤슬·구시가지 날씨 및 보트/자전거 투어 가능 여부 확인",
    url: "https://en.lac-annecy.com/webcams/",
  },
];

function buildTripCalendar(): TripDayRisk[] {
  const days: TripDayRisk[] = [];
  const startUtc = Date.UTC(2027, 4, 23); // 2027-05-23
  const endUtc = Date.UTC(2027, 5, 13); // 2027-06-13

  for (let ms = startUtc; ms <= endUtc; ms += 86_400_000) {
    const d = new Date(ms);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    const dow = d.getUTCDay();
    const dateStr = `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const risks: RiskTag[] = [];

    // 2027-06-02: Festa della Repubblica
    if (dateStr === "2027-06-02") {
      risks.push({
        label: "🇮🇹 이탈리아 공화국의 날 (Festa della Repubblica)",
        detail:
          "로마·나폴리 관공서 및 일부 상점 휴무, 주요 광장 퍼레이드로 교통 통제 및 인파 주의",
        severity: "high",
      });
    }

    // Mondays: Musée d'Orsay closed
    if (dow === 1) {
      risks.push({
        label: "오르세 미술관 정기 휴관 (매주 월)",
        detail: "파리 오르세 미술관 매주 월요일 휴관 — 일정 배치 시 주의",
        severity: "medium",
      });
    }

    // Tuesdays: Louvre closed
    if (dow === 2) {
      risks.push({
        label: "루브르 박물관 정기 휴관 (매주 화)",
        detail: "파리 루브르 박물관 매주 화요일 휴관 — 수·금 야간개장 활용 추천",
        severity: "medium",
      });
    }

    // Sundays: Vatican Museums closed (except last Sunday of the month: 2027-05-30)
    if (dow === 0) {
      if (dateStr === "2027-05-30") {
        risks.push({
          label: "바티칸 박물관 무료 개방일 (5월 마지막 일요일)",
          detail:
            "09:00~14:00 무료 개방(마지막 입장 12:30), 대기 줄 매우 길어 유료 평일 방문 권장",
          severity: "info",
        });
      } else {
        risks.push({
          label: "바티칸 박물관 정기 휴관 (매주 일)",
          detail: "바티칸 박물관은 마지막 주 일요일을 제외한 매주 일요일 휴관",
          severity: "medium",
        });
      }
    }

    days.push({
      date: dateStr,
      shortDate: `${m}/${day}`,
      weekdayKo: WEEKDAYS_KO[dow] ?? "",
      risks,
    });
  }

  return days;
}

export function DestinationsClient() {
  const [onlyRisky, setOnlyRisky] = useState(true);
  const allDays = useMemo(() => buildTripCalendar(), []);
  const visibleDays = useMemo(
    () => (onlyRisky ? allDays.filter((d) => d.risks.length > 0) : allDays),
    [allDays, onlyRisky]
  );

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold tracking-wide text-ink-muted">
          스위스·안시 실시간 웹캠 &amp; 2027 유럽 공휴일·미술관 휴관 체커
        </p>
        <h1 className="text-xl font-bold text-ink-primary mt-0.5">
          웹캠 &amp; 휴무일 허브
        </h1>
      </div>

      {/* Live Mountain Webcam Hub */}
      <section className="space-y-3.5">
        <div className="rounded-2xl bg-brand-soft border border-atl-border p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-surface border border-atl-border flex items-center justify-center text-brand shrink-0">
            <CloudSun className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-bold text-ink-primary">
              🌤️ 아침 출발 전 구름·시야 확인용 라이브 웹캠 허브
            </p>
            <p className="text-xs text-ink-secondary mt-0.5 leading-relaxed">
              융프라우요흐·피르스트·멘리헨은 고산 날씨 변동이 큽니다. 아침에 웹캠으로 정상 시야를 확인한 뒤 산악열차 티켓을 결제하세요.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {WEBCAMS.map((cam) => (
            <article
              key={cam.id}
              className="rounded-2xl bg-surface border border-border p-4 md:p-5 flex flex-col justify-between gap-3.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-brand-soft text-brand border border-atl-border">
                    {cam.region}
                  </span>
                  <span className="text-xs font-semibold text-ink-muted num">
                    해발 {cam.elevation}
                  </span>
                </div>

                <h2 className="text-base font-bold text-ink-primary flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                  <span>{cam.title}</span>
                </h2>

                <p className="text-xs text-ink-secondary leading-relaxed">
                  {cam.description}
                </p>
              </div>

              <a
                href={cam.url}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-4 rounded-xl bg-surface-subtle hover:bg-brand hover:text-white border border-border hover:border-brand text-xs font-semibold text-ink-primary inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>실시간 웹캠 보기</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </article>
          ))}
        </div>
      </section>

      {/* Holiday & Museum Closed Risk Timeline */}
      <section className="rounded-2xl bg-surface border border-border p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-brand" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-ink-primary">
                공휴일 &amp; 미술관 휴관 리스크 타임라인 (5/23 ~ 6/13)
              </h2>
              <p className="text-xs text-ink-muted num">
                22일 일정 중 주의 필요 {allDays.filter((d) => d.risks.length > 0).length}일
              </p>
            </div>
          </div>

          <div className="inline-flex items-center rounded-xl bg-surface-subtle p-1 border border-border self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setOnlyRisky(true)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                onlyRisky
                  ? "bg-surface text-brand shadow-xs"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              주의 일정만
            </button>
            <button
              type="button"
              onClick={() => setOnlyRisky(false)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                !onlyRisky
                  ? "bg-surface text-brand shadow-xs"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              전체 22일
            </button>
          </div>
        </div>

        <div className="divide-y divide-border/70 border border-border/70 rounded-xl overflow-hidden">
          {visibleDays.map((day) => (
            <div
              key={day.date}
              className="p-3.5 bg-surface flex flex-col sm:flex-row sm:items-start gap-2.5 sm:gap-4"
            >
              <div className="w-24 shrink-0 flex items-center gap-1.5 num">
                <span className="text-sm font-bold text-ink-primary">
                  {day.shortDate}
                </span>
                <span
                  className={`text-xs font-semibold px-1.5 py-0.5 rounded ${
                    day.weekdayKo === "일"
                      ? "bg-rise-bg text-rise-text"
                      : day.weekdayKo === "토"
                        ? "bg-brand-soft text-brand"
                        : "bg-surface-subtle text-ink-secondary"
                  }`}
                >
                  {day.weekdayKo}
                </span>
              </div>

              <div className="flex-1 space-y-2">
                {day.risks.length === 0 ? (
                  <p className="text-xs text-ink-muted">특이 휴무일 없음</p>
                ) : (
                  day.risks.map((risk, idx) => (
                    <div
                      key={idx}
                      className={`rounded-xl border px-3 py-2 text-xs space-y-0.5 ${
                        risk.severity === "high"
                          ? "bg-rise-bg border-rise-border text-rise-text"
                          : risk.severity === "medium"
                            ? "bg-amber-50 border-amber-200 text-amber-900"
                            : "bg-brand-soft border-atl-border text-brand"
                      }`}
                    >
                      <p className="font-semibold flex items-center gap-1.5">
                        {risk.severity === "info" ? (
                          <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <AlertTriangle
                            className="w-3.5 h-3.5 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span>{risk.label}</span>
                      </p>
                      <p className="opacity-85 leading-relaxed">{risk.detail}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
