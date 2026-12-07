import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase";
import {
  formatFlightAlertMessage,
  formatHotelAlertMessage,
  sendTelegramHtml,
} from "@/lib/telegram";
import type {
  AlertReason,
  FlightTracker,
  HotelTracker,
  PriceSnapshot,
  TrackerType,
} from "@/types/database";

const DEFAULT_ATL_MIN_DIFF_KRW = 10_000;

interface AlertSettingsRow {
  all_time_low_min_diff_krw: number;
  telegram_alerts_enabled: boolean;
}

interface LastAlertRow {
  new_price_krw: number | null;
}

async function loadAlertSettings(): Promise<AlertSettingsRow> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from("app_settings")
    .select("all_time_low_min_diff_krw, telegram_alerts_enabled")
    .eq("id", 1)
    .maybeSingle<AlertSettingsRow>();

  return {
    all_time_low_min_diff_krw:
      data?.all_time_low_min_diff_krw ?? DEFAULT_ATL_MIN_DIFF_KRW,
    telegram_alerts_enabled: data?.telegram_alerts_enabled ?? true,
  };
}

/**
 * Pure alert rule evaluator in strict priority order:
 * 1. availability_reopened (hotels only)
 * 2. target_hit
 * 3. all_time_low
 * 4. price_drop
 */
export function determineAlertReason(params: {
  trackerType: TrackerType;
  prevAvailable: boolean;
  newAvailable: boolean;
  prevPrice: number | null;
  historicalMin: number | null;
  newPrice: number | null;
  targetPrice: number | null;
  dropThreshold: number;
  allTimeLowMinDiff: number;
}): AlertReason | null {
  const {
    trackerType,
    prevAvailable,
    newAvailable,
    prevPrice,
    historicalMin,
    newPrice,
    targetPrice,
    dropThreshold,
    allTimeLowMinDiff,
  } = params;

  if (newPrice === null || !newAvailable) {
    return null;
  }

  // 1. Hotel room availability reopened
  if (trackerType === "hotel" && !prevAvailable && newAvailable) {
    return "availability_reopened";
  }

  // 2. Target price hit
  if (
    targetPrice !== null &&
    newPrice <= targetPrice &&
    (prevPrice === null ||
      prevPrice > targetPrice ||
      newPrice <= prevPrice - 10_000)
  ) {
    return "target_hit";
  }

  // First baseline run only alerts on target_hit above
  if (prevPrice === null && historicalMin === null) {
    return null;
  }

  // 3. All-time low (with FX-noise filter)
  if (
    historicalMin !== null &&
    newPrice <= historicalMin - allTimeLowMinDiff
  ) {
    return "all_time_low";
  }

  // 4. Significant drop vs previous snapshot
  if (prevPrice !== null && newPrice <= prevPrice - dropThreshold) {
    return "price_drop";
  }

  return null;
}

async function isDuplicateAlert(
  trackerType: TrackerType,
  trackerId: string,
  newPriceKrw: number,
  reason: AlertReason
): Promise<boolean> {
  if (reason === "availability_reopened") {
    return false;
  }

  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from("alert_logs")
    .select("new_price_krw")
    .eq("tracker_type", trackerType)
    .eq("tracker_id", trackerId)
    .eq("telegram_sent", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<LastAlertRow>();

  return data?.new_price_krw === newPriceKrw;
}

async function recordAlertLog(params: {
  trackerType: TrackerType;
  trackerId: string;
  trackerName: string;
  reason: AlertReason;
  previousPriceKrw: number | null;
  newPriceKrw: number;
  otaName: string | null;
  bookingUrl: string | null;
  telegramSent: boolean;
  telegramError: string | null;
}): Promise<void> {
  const supabase = getSupabaseAdmin();
  const deltaKrw =
    params.previousPriceKrw !== null
      ? params.newPriceKrw - params.previousPriceKrw
      : null;

  const { error } = await supabase.from("alert_logs").insert({
    tracker_type: params.trackerType,
    tracker_id: params.trackerId,
    tracker_name: params.trackerName,
    alert_reason: params.reason,
    previous_price_krw: params.previousPriceKrw,
    new_price_krw: params.newPriceKrw,
    delta_krw: deltaKrw,
    ota_name: params.otaName,
    booking_url: params.bookingUrl,
    telegram_sent: params.telegramSent,
    telegram_error: params.telegramError,
  });

  if (error) {
    console.error("[recordAlertLog] Failed to insert alert_logs:", error);
  }
}

export async function evaluateAndSendFlightAlert(params: {
  previousTracker: FlightTracker;
  updatedTracker: FlightTracker;
  snapshot: PriceSnapshot;
}): Promise<boolean> {
  const { previousTracker, updatedTracker, snapshot } = params;
  if (snapshot.price_krw === null || !snapshot.is_available) {
    return false;
  }

  const settings = await loadAlertSettings();
  if (!settings.telegram_alerts_enabled) {
    return false;
  }

  const reason = determineAlertReason({
    trackerType: "flight",
    prevAvailable: previousTracker.latest_match_type !== "unavailable",
    newAvailable: snapshot.is_available,
    prevPrice: previousTracker.latest_price_krw,
    historicalMin: previousTracker.lowest_price_krw,
    newPrice: snapshot.price_krw,
    targetPrice: updatedTracker.target_price_krw,
    dropThreshold: updatedTracker.alert_drop_threshold_krw,
    allTimeLowMinDiff: settings.all_time_low_min_diff_krw,
  });

  if (!reason) return false;

  const duplicate = await isDuplicateAlert(
    "flight",
    updatedTracker.id,
    snapshot.price_krw,
    reason
  );
  if (duplicate) return false;

  const html = formatFlightAlertMessage({
    flight: updatedTracker,
    reason,
    previousPriceKrw: previousTracker.latest_price_krw,
    newPriceKrw: snapshot.price_krw,
    bookingUrl: snapshot.booking_url,
  });

  const sendResult = await sendTelegramHtml(html);

  await recordAlertLog({
    trackerType: "flight",
    trackerId: updatedTracker.id,
    trackerName: `${updatedTracker.flight_number} ${updatedTracker.label}`,
    reason,
    previousPriceKrw: previousTracker.latest_price_krw,
    newPriceKrw: snapshot.price_krw,
    otaName: snapshot.ota_name ?? "Korean Air",
    bookingUrl: snapshot.booking_url,
    telegramSent: sendResult.ok,
    telegramError: sendResult.ok ? null : (sendResult.error ?? "Unknown error"),
  });

  return sendResult.ok;
}

export async function evaluateAndSendHotelAlert(params: {
  previousTracker: HotelTracker;
  updatedTracker: HotelTracker;
  snapshot: PriceSnapshot;
}): Promise<boolean> {
  const { previousTracker, updatedTracker, snapshot } = params;
  if (snapshot.price_krw === null || !snapshot.is_available) {
    return false;
  }

  const settings = await loadAlertSettings();
  if (!settings.telegram_alerts_enabled) {
    return false;
  }

  const reason = determineAlertReason({
    trackerType: "hotel",
    prevAvailable: previousTracker.is_available,
    newAvailable: snapshot.is_available,
    prevPrice: previousTracker.latest_price_krw,
    historicalMin: previousTracker.lowest_price_krw,
    newPrice: snapshot.price_krw,
    targetPrice: updatedTracker.target_price_krw,
    dropThreshold: updatedTracker.alert_drop_threshold_krw,
    allTimeLowMinDiff: settings.all_time_low_min_diff_krw,
  });

  if (!reason) return false;

  const duplicate = await isDuplicateAlert(
    "hotel",
    updatedTracker.id,
    snapshot.price_krw,
    reason
  );
  if (duplicate) return false;

  const html = formatHotelAlertMessage({
    hotel: updatedTracker,
    reason,
    previousPriceKrw: previousTracker.latest_price_krw,
    newPriceKrw: snapshot.price_krw,
    pricePerNightKrw: snapshot.price_per_night_krw,
    otaName: snapshot.ota_name,
    bookingUrl: snapshot.booking_url,
  });

  const sendResult = await sendTelegramHtml(html);

  await recordAlertLog({
    trackerType: "hotel",
    trackerId: updatedTracker.id,
    trackerName: updatedTracker.name,
    reason,
    previousPriceKrw: previousTracker.latest_price_krw,
    newPriceKrw: snapshot.price_krw,
    otaName: snapshot.ota_name,
    bookingUrl: snapshot.booking_url,
    telegramSent: sendResult.ok,
    telegramError: sendResult.ok ? null : (sendResult.error ?? "Unknown error"),
  });

  return sendResult.ok;
}
