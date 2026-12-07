import type { TravelClass } from "@/types/database";

const KST_TIME_ZONE = "Asia/Seoul";

const krwNumberFormatter = new Intl.NumberFormat("ko-KR", {
  maximumFractionDigits: 0,
});

/**
 * Format an integer KRW amount as "1,240,000원".
 */
export function formatKrw(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return "—";
  }
  return `${krwNumberFormatter.format(Math.round(amount))}원`;
}

/**
 * Format a signed KRW delta as "-85,000원" or "+15,000원" (or "0원").
 */
export function formatKrwDelta(delta: number): string {
  const rounded = Math.round(delta);
  if (rounded === 0) return "0원";
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${krwNumberFormatter.format(Math.abs(rounded))}원`;
}

/**
 * Return today's date string in KST ("YYYY-MM-DD").
 */
export function getKstTodayDateString(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: KST_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Return the current KST year-month key ("YYYY-MM").
 */
export function getKstMonthKey(now: Date = new Date()): string {
  return getKstTodayDateString(now).slice(0, 7);
}

/**
 * Compute integer days from startDate ("YYYY-MM-DD") to endDate ("YYYY-MM-DD").
 */
export function diffCalendarDays(startDate: string, endDate: string): number {
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  if (
    sy === undefined ||
    sm === undefined ||
    sd === undefined ||
    ey === undefined ||
    em === undefined ||
    ed === undefined
  ) {
    return 0;
  }
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((endUtc - startUtc) / 86_400_000);
}

/**
 * Compute D-Day remaining from today (KST) to targetDate ("YYYY-MM-DD").
 * Positive = target is in the future (e.g. 76 -> "D-76").
 * Zero = today ("D-Day").
 * Negative = past ("D+3").
 */
export function getDDayCount(targetDate: string, now: Date = new Date()): number {
  const todayKst = getKstTodayDateString(now);
  return diffCalendarDays(todayKst, targetDate);
}

/**
 * Format a D-Day integer as "D-76", "D-Day", or "D+3".
 */
export function formatDDay(daysRemaining: number): string {
  if (daysRemaining > 0) return `D-${daysRemaining}`;
  if (daysRemaining === 0) return "D-Day";
  return `D+${Math.abs(daysRemaining)}`;
}

/**
 * Format an ISO timestamp in KST as "MM.DD HH:mm".
 */
export function formatKstDateTime(isoString: string | null | undefined): string {
  if (!isoString) return "미조회";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "—";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: KST_TIME_ZONE,
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const month = parts.find((p) => p.type === "month")?.value ?? "00";
  const day = parts.find((p) => p.type === "day")?.value ?? "00";
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${month}.${day} ${hour}:${minute}`;
}

/**
 * Format a YYYY-MM-DD date as "M/D" (e.g. "5/23").
 */
export function formatShortMonthDay(dateString: string): string {
  const [, month, day] = dateString.split("-").map(Number);
  if (!month || !day) return dateString;
  return `${month}/${day}`;
}

/**
 * Korean label for SerpApi travel_class numeric enum.
 */
export function getTravelClassLabel(travelClass: TravelClass): string {
  switch (travelClass) {
    case 1:
      return "이코노미";
    case 2:
      return "프리미엄 일반석";
    case 3:
      return "프레스티지";
    case 4:
      return "일등석";
  }
}

/**
 * Build the Korean Air booking search deep link (triggers Universal Link on mobile).
 */
export function buildKoreanAirUrl(): string {
  return "https://www.koreanair.com/booking/search";
}

/**
 * Build a fallback Google Flights one-way search URL for a flight leg.
 */
export function buildGoogleFlightsUrl(params: {
  departureId: string;
  arrivalId: string;
  departureDate: string;
}): string {
  const { departureId, arrivalId, departureDate } = params;
  const query = encodeURIComponent(
    `Flights to ${arrivalId} from ${departureId} on ${departureDate} oneway`
  );
  return `https://www.google.com/travel/flights?q=${query}`;
}
