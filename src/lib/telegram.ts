import "server-only";

import {
  buildGoogleFlightsUrl,
  buildKoreanAirUrl,
  diffCalendarDays,
  formatKrw,
  formatKrwDelta,
  formatKstDateTime,
  getTravelClassLabel,
} from "@/lib/format";
import type {
  AlertReason,
  BookingMilestone,
  FlightTracker,
  HotelTracker,
} from "@/types/database";

const TELEGRAM_TIMEOUT_MS = 5_000;

export interface TelegramSendResult {
  ok: boolean;
  error?: string;
}

export interface TelegramConfigSummary {
  configured: boolean;
  bot_token_preview: string | null;
  chat_id_preview: string | null;
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getAppBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://via27.vercel.app";
  return raw.replace(/\/+$/, "");
}

function maskSecret(value: string, visibleStart: number, visibleEnd: number): string {
  if (value.length <= visibleStart + visibleEnd) {
    return "•".repeat(Math.max(4, value.length));
  }
  return `${value.slice(0, visibleStart)}••••${value.slice(-visibleEnd)}`;
}

export function getTelegramConfigSummary(): TelegramConfigSummary {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  const configured = Boolean(
    token &&
      chatId &&
      !token.startsWith("123456789:") &&
      chatId !== "-1001234567890"
  );

  return {
    configured,
    bot_token_preview: token ? maskSecret(token, 6, 4) : null,
    chat_id_preview: chatId ? maskSecret(chatId, 4, 3) : null,
  };
}

/**
 * Send an HTML-formatted message via Telegram Bot API (5s timeout).
 */
export async function sendTelegramHtml(html: string): Promise<TelegramSendResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!token || !chatId) {
    return {
      ok: false,
      error:
        "TELEGRAM_BOT_TOKEN 또는 TELEGRAM_CHAT_ID 환경변수가 설정되어 있지 않습니다.",
    };
  }

  const endpoint = `https://api.telegram.org/bot${token}/sendMessage`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: html,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
    };

    if (!response.ok || !data.ok) {
      return {
        ok: false,
        error: data.description ?? `Telegram API HTTP ${response.status}`,
      };
    }

    return { ok: true };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Telegram 전송 중 오류 발생";
    return { ok: false, error: message };
  }
}

const FLIGHT_REASON_TITLES: Record<AlertReason, string> = {
  all_time_low: "항공권 최저가 갱신",
  target_hit: "항공권 목표가 도달",
  price_drop: "항공권 가격 하락",
  availability_reopened: "항공권 좌석 오픈",
};

export function formatFlightAlertMessage(params: {
  flight: FlightTracker;
  reason: AlertReason;
  previousPriceKrw: number | null;
  newPriceKrw: number;
  bookingUrl: string | null;
}): string {
  const { flight, reason, previousPriceKrw, newPriceKrw, bookingUrl } = params;
  const title = FLIGHT_REASON_TITLES[reason];
  const cabin = getTravelClassLabel(flight.travel_class);
  const delta =
    previousPriceKrw !== null ? newPriceKrw - previousPriceKrw : null;

  const priceLine =
    previousPriceKrw !== null && delta !== null
      ? `${formatKrw(previousPriceKrw)} → <b>${formatKrw(newPriceKrw)}</b> (▼ ${formatKrwDelta(delta)})`
      : `<b>${formatKrw(newPriceKrw)}</b>`;

  const targetText =
    flight.target_price_krw !== null
      ? formatKrw(flight.target_price_krw)
      : "미설정";
  const bookedClassText = flight.booked_fare_class
    ? escapeHtml(flight.booked_fare_class)
    : "미입력";

  const koreanAirUrl = buildKoreanAirUrl();
  const googleUrl =
    bookingUrl ||
    buildGoogleFlightsUrl({
      departureId: flight.departure_id,
      arrivalId: flight.arrival_id,
      departureDate: flight.departure_date,
    });
  const dashboardUrl = `${getAppBaseUrl()}/flights`;

  return [
    `✈️ <b>[${escapeHtml(title)}]</b> ${escapeHtml(flight.label)}`,
    `• 편명: ${escapeHtml(flight.flight_number)} (${escapeHtml(flight.departure_date)} · ${escapeHtml(cabin)})`,
    `• 가격: ${priceLine}`,
    `• 목표가: ${targetText} | 예약 클래스: ${bookedClassText}`,
    "",
    `🔗 <a href="${escapeHtml(koreanAirUrl)}">대한항공 열기</a> · <a href="${escapeHtml(googleUrl)}">Google Flights</a> · <a href="${escapeHtml(dashboardUrl)}">대시보드</a>`,
  ].join("\n");
}

const HOTEL_REASON_TITLES: Record<AlertReason, string> = {
  all_time_low: "최저가 갱신",
  target_hit: "목표가 도달",
  price_drop: "하락",
  availability_reopened: "객실 오픈",
};

export function formatHotelAlertMessage(params: {
  hotel: HotelTracker;
  reason: AlertReason;
  previousPriceKrw: number | null;
  newPriceKrw: number;
  pricePerNightKrw: number | null;
  otaName: string | null;
  bookingUrl: string | null;
}): string {
  const {
    hotel,
    reason,
    previousPriceKrw,
    newPriceKrw,
    pricePerNightKrw,
    otaName,
    bookingUrl,
  } = params;

  const cityLabel =
    hotel.city === "기타" && hotel.custom_city_name
      ? hotel.custom_city_name
      : hotel.city;
  const nights = Math.max(
    1,
    diffCalendarDays(hotel.check_in_date, hotel.check_out_date)
  );
  const otaLabel = otaName ?? "OTA";
  const dashboardUrl = `${getAppBaseUrl()}/hotels`;

  if (reason === "availability_reopened") {
    const linkLine = bookingUrl
      ? `🔗 <a href="${escapeHtml(bookingUrl)}">객실 확인하기</a> · <a href="${escapeHtml(dashboardUrl)}">대시보드</a>`
      : `🔗 <a href="${escapeHtml(dashboardUrl)}">대시보드</a>`;

    return [
      `🔓 <b>[${escapeHtml(cityLabel)} 숙소 객실 오픈]</b> ${escapeHtml(hotel.name)}`,
      `• 일정: ${escapeHtml(hotel.check_in_date)} ~ ${escapeHtml(hotel.check_out_date)} (${nights}박 · 성인 ${hotel.adults}명)`,
      `• 현재 최저가: <b>${formatKrw(newPriceKrw)}</b> (${escapeHtml(otaLabel)})`,
      "",
      linkLine,
    ].join("\n");
  }

  const reasonSuffix = HOTEL_REASON_TITLES[reason];
  const delta =
    previousPriceKrw !== null ? newPriceKrw - previousPriceKrw : null;
  const priceLine =
    previousPriceKrw !== null && delta !== null
      ? `${formatKrw(previousPriceKrw)} → <b>${formatKrw(newPriceKrw)}</b> (▼ ${formatKrwDelta(delta)})`
      : `<b>${formatKrw(newPriceKrw)}</b>`;
  const perNightText =
    pricePerNightKrw !== null ? ` (1박 약 ${formatKrw(pricePerNightKrw)})` : "";

  const linkLine = bookingUrl
    ? `🔗 <a href="${escapeHtml(bookingUrl)}">${escapeHtml(otaLabel)} 바로 예약</a> · <a href="${escapeHtml(dashboardUrl)}">대시보드</a>`
    : `🔗 <a href="${escapeHtml(dashboardUrl)}">대시보드</a>`;

  return [
    `🏨 <b>[${escapeHtml(cityLabel)} 숙소 ${escapeHtml(reasonSuffix)}]</b> ${escapeHtml(hotel.name)}`,
    `• 일정: ${escapeHtml(hotel.check_in_date)} ~ ${escapeHtml(hotel.check_out_date)} (${nights}박 · 성인 ${hotel.adults}명)`,
    `• 가격: ${priceLine}`,
    `• 최저가 OTA: <b>${escapeHtml(otaLabel)}</b>${perNightText}`,
    "",
    linkLine,
  ].join("\n");
}

export function formatBookingMilestoneAlertMessage(
  milestone: BookingMilestone,
  kind: "d3" | "open_today"
): string {
  const openKst = formatKstDateTime(milestone.open_date);
  const bookingsUrl = `${getAppBaseUrl()}/bookings`;

  const header =
    kind === "open_today"
      ? `🔥 <b>[예매 오늘 오픈!]</b> ${escapeHtml(milestone.title)}`
      : `🎟️ <b>[예매 오픈 D-3 안내]</b> ${escapeHtml(milestone.title)}`;

  const lines: string[] = [header];
  if (milestone.route_or_location) {
    lines.push(`• 구간/장소: ${escapeHtml(milestone.route_or_location)}`);
  }
  lines.push(`• 오픈 일시: <b>${escapeHtml(openKst)} KST</b>`);
  if (milestone.plan_b_notes) {
    lines.push(`• 플랜 B 메모: ${escapeHtml(milestone.plan_b_notes)}`);
  }
  lines.push("");

  if (milestone.booking_url) {
    lines.push(
      `🔗 <a href="${escapeHtml(milestone.booking_url)}">예매처 바로가기</a> · <a href="${escapeHtml(bookingsUrl)}">예매 캘린더</a>`
    );
  } else {
    lines.push(`🔗 <a href="${escapeHtml(bookingsUrl)}">예매 캘린더 열기</a>`);
  }

  return lines.join("\n");
}

export async function sendTelegramTestMessage(): Promise<TelegramSendResult> {
  const nowKst = formatKstDateTime(new Date().toISOString());
  const dashboardUrl = getAppBaseUrl();

  const html = [
    `🔔 <b>[Via27 텔레그램 알림 테스트]</b>`,
    `• 연결 상태: 정상 수신 확인 (${escapeHtml(nowKst)} KST)`,
    `• 2027 유럽 항공권 및 숙소 가격 변동 시 이 채팅방으로 즉시 알림이 발송됩니다.`,
    "",
    `🔗 <a href="${escapeHtml(dashboardUrl)}">Via27 대시보드 열기</a>`,
  ].join("\n");

  return sendTelegramHtml(html);
}
