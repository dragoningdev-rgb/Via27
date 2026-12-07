import "server-only";

import {
  evaluateAndSendFlightAlert,
  evaluateAndSendHotelAlert,
} from "@/lib/alerts";
import {
  assertQuotaAvailable,
  getQuotaStatus,
  logApiUsage,
} from "@/lib/quota";
import {
  fetchFlightFromSerpApi,
  fetchHotelDetailFromSerpApi,
  SerpApiFetchError,
  type FlightFetchResult,
  type HotelDetailFetchResult,
} from "@/lib/serpapi";
import { getSupabaseAdmin } from "@/lib/supabase";
import type {
  FlightTracker,
  HotelTracker,
  PriceSnapshot,
  QuotaStatus,
} from "@/types/database";

export const MANUAL_REFRESH_COOLDOWN_SECONDS = 600; // 10 minutes

export class TrackerNotFoundError extends Error {
  constructor(message = "추적 항목을 찾을 수 없습니다.") {
    super(message);
    this.name = "TrackerNotFoundError";
  }
}

export class CooldownActiveError extends Error {
  public readonly code = "COOLDOWN_ACTIVE" as const;
  public readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super(`10분 쿨다운이 적용 중입니다. ${retryAfterSeconds}초 후 다시 시도해 주세요.`);
    this.name = "CooldownActiveError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/**
 * Clean extension point for Phase 4 Telegram alert evaluation.
 */
export interface FlightAlertEvaluationContext {
  previousTracker: FlightTracker;
  updatedTracker: FlightTracker;
  snapshot: PriceSnapshot;
  purpose: "manual" | "cron";
}

export type FlightAlertEvaluator = (
  context: FlightAlertEvaluationContext
) => Promise<boolean>;

export interface CheckFlightResult {
  flight: FlightTracker;
  snapshot: PriceSnapshot;
  alert_triggered: boolean;
  quota: QuotaStatus;
}

/**
 * Returns remaining cooldown seconds (> 0 if still within 10-minute window).
 */
export function getCooldownRemainingSeconds(
  lastCheckedAt: string | null | undefined,
  nowMs: number = Date.now()
): number {
  if (!lastCheckedAt) return 0;
  const lastMs = Date.parse(lastCheckedAt);
  if (Number.isNaN(lastMs)) return 0;
  const elapsedSeconds = Math.floor((nowMs - lastMs) / 1000);
  const remaining = MANUAL_REFRESH_COOLDOWN_SECONDS - elapsedSeconds;
  return remaining > 0 ? remaining : 0;
}

/**
 * Shared single-flight check pipeline used by manual refresh and (Phase 4) cron.
 */
export async function checkFlightTracker(
  flightId: string,
  purpose: "manual" | "cron",
  options?: { evaluateAlert?: FlightAlertEvaluator }
): Promise<CheckFlightResult> {
  const supabase = getSupabaseAdmin();

  const { data: tracker, error: fetchError } = await supabase
    .from("flight_trackers")
    .select("*")
    .eq("id", flightId)
    .maybeSingle<FlightTracker>();

  if (fetchError) {
    throw new Error(`항공권 조회 실패: ${fetchError.message}`);
  }
  if (!tracker) {
    throw new TrackerNotFoundError("해당 항공권 트래커를 찾을 수 없습니다.");
  }

  if (purpose === "manual") {
    const remaining = getCooldownRemainingSeconds(tracker.last_checked_at);
    if (remaining > 0) {
      throw new CooldownActiveError(remaining);
    }
  }

  // Enforce monthly Quota Shield before calling SerpApi
  await assertQuotaAvailable(purpose);

  let fetchResult: FlightFetchResult;
  try {
    fetchResult = await fetchFlightFromSerpApi(tracker);
    await logApiUsage({
      engine: "google_flights",
      purpose,
      trackerId: tracker.id,
      httpStatus: fetchResult.httpStatus,
      success: true,
    });
  } catch (error) {
    const httpStatus =
      error instanceof SerpApiFetchError ? error.httpStatus : null;
    const errorMessage =
      error instanceof Error ? error.message : "Unknown SerpApi error";
    await logApiUsage({
      engine: "google_flights",
      purpose,
      trackerId: tracker.id,
      httpStatus,
      success: false,
      errorMessage,
    });
    throw error;
  }

  const nowIso = new Date().toISOString();

  // Insert historical snapshot
  const { data: snapshot, error: snapshotError } = await supabase
    .from("price_snapshots")
    .insert({
      tracker_type: "flight",
      tracker_id: tracker.id,
      price_krw: fetchResult.price_krw,
      price_per_night_krw: null,
      is_available: fetchResult.is_available,
      match_type: fetchResult.match_type,
      ota_name: fetchResult.ota_name,
      booking_url: fetchResult.booking_url,
      ota_breakdown: [],
      raw_summary: fetchResult.raw_summary,
      fetched_at: nowIso,
    })
    .select("*")
    .single<PriceSnapshot>();

  if (snapshotError || !snapshot) {
    throw new Error(
      `스냅샷 저장 실패: ${snapshotError?.message ?? "unknown error"}`
    );
  }

  // Compute denormalized telemetry updates
  const nextPreviousPrice =
    tracker.latest_price_krw !== null
      ? tracker.latest_price_krw
      : tracker.previous_price_krw;

  const nextLowestPrice =
    fetchResult.price_krw === null
      ? tracker.lowest_price_krw
      : tracker.lowest_price_krw === null
        ? fetchResult.price_krw
        : Math.min(tracker.lowest_price_krw, fetchResult.price_krw);

  const { data: updatedFlight, error: updateError } = await supabase
    .from("flight_trackers")
    .update({
      previous_price_krw: nextPreviousPrice,
      latest_price_krw: fetchResult.price_krw,
      lowest_price_krw: nextLowestPrice,
      latest_match_type: fetchResult.match_type,
      latest_booking_url: fetchResult.booking_url,
      last_checked_at: nowIso,
    })
    .eq("id", tracker.id)
    .select("*")
    .single<FlightTracker>();

  if (updateError || !updatedFlight) {
    throw new Error(
      `항공권 트래커 업데이트 실패: ${updateError?.message ?? "unknown error"}`
    );
  }

  const evaluator = options?.evaluateAlert ?? evaluateAndSendFlightAlert;
  const alertTriggered = await evaluator({
    previousTracker: tracker,
    updatedTracker: updatedFlight,
    snapshot,
    purpose,
  });

  const quota = await getQuotaStatus();

  return {
    flight: updatedFlight,
    snapshot,
    alert_triggered: alertTriggered,
    quota,
  };
}

// ============================================================================
// Hotel Monitoring Pipeline
// ============================================================================

export interface HotelAlertEvaluationContext {
  previousTracker: HotelTracker;
  updatedTracker: HotelTracker;
  snapshot: PriceSnapshot;
  purpose: "manual" | "cron";
}

export type HotelAlertEvaluator = (
  context: HotelAlertEvaluationContext
) => Promise<boolean>;

export interface CheckHotelResult {
  hotel: HotelTracker;
  snapshot: PriceSnapshot;
  alert_triggered: boolean;
  quota: QuotaStatus;
}

/**
 * Shared single-hotel pinpoint check pipeline used by manual refresh and (Phase 4) cron.
 */
export async function checkHotelTracker(
  hotelId: string,
  purpose: "manual" | "cron",
  options?: { evaluateAlert?: HotelAlertEvaluator }
): Promise<CheckHotelResult> {
  const supabase = getSupabaseAdmin();

  const { data: tracker, error: fetchError } = await supabase
    .from("hotel_trackers")
    .select("*")
    .eq("id", hotelId)
    .maybeSingle<HotelTracker>();

  if (fetchError) {
    throw new Error(`숙소 조회 실패: ${fetchError.message}`);
  }
  if (!tracker) {
    throw new TrackerNotFoundError("해당 숙소 트래커를 찾을 수 없습니다.");
  }

  if (purpose === "manual") {
    const remaining = getCooldownRemainingSeconds(tracker.last_checked_at);
    if (remaining > 0) {
      throw new CooldownActiveError(remaining);
    }
  }

  // Enforce monthly Quota Shield before calling SerpApi
  await assertQuotaAvailable(purpose);

  let fetchResult: HotelDetailFetchResult;
  try {
    fetchResult = await fetchHotelDetailFromSerpApi(tracker);
    await logApiUsage({
      engine: "google_hotels",
      purpose,
      trackerId: tracker.id,
      httpStatus: fetchResult.httpStatus,
      success: true,
    });
  } catch (error) {
    const httpStatus =
      error instanceof SerpApiFetchError ? error.httpStatus : null;
    const errorMessage =
      error instanceof Error ? error.message : "Unknown SerpApi error";
    await logApiUsage({
      engine: "google_hotels",
      purpose,
      trackerId: tracker.id,
      httpStatus,
      success: false,
      errorMessage,
    });
    throw error;
  }

  const nowIso = new Date().toISOString();

  // Insert historical snapshot
  const { data: snapshot, error: snapshotError } = await supabase
    .from("price_snapshots")
    .insert({
      tracker_type: "hotel",
      tracker_id: tracker.id,
      price_krw: fetchResult.price_krw,
      price_per_night_krw: fetchResult.price_per_night_krw,
      is_available: fetchResult.is_available,
      match_type: fetchResult.is_available ? "exact" : "unavailable",
      ota_name: fetchResult.ota_name,
      booking_url: fetchResult.booking_url,
      ota_breakdown: fetchResult.ota_breakdown,
      raw_summary: fetchResult.raw_summary,
      fetched_at: nowIso,
    })
    .select("*")
    .single<PriceSnapshot>();

  if (snapshotError || !snapshot) {
    throw new Error(
      `숙소 스냅샷 저장 실패: ${snapshotError?.message ?? "unknown error"}`
    );
  }

  // Compute denormalized telemetry updates
  const nextPreviousPrice =
    tracker.latest_price_krw !== null
      ? tracker.latest_price_krw
      : tracker.previous_price_krw;

  const nextLowestPrice =
    fetchResult.price_krw === null
      ? tracker.lowest_price_krw
      : tracker.lowest_price_krw === null
        ? fetchResult.price_krw
        : Math.min(tracker.lowest_price_krw, fetchResult.price_krw);

  const { data: updatedHotel, error: updateError } = await supabase
    .from("hotel_trackers")
    .update({
      is_available: fetchResult.is_available,
      previous_price_krw: nextPreviousPrice,
      latest_price_krw: fetchResult.price_krw,
      latest_price_per_night_krw: fetchResult.price_per_night_krw,
      lowest_price_krw: nextLowestPrice,
      latest_ota_name: fetchResult.ota_name,
      latest_booking_url: fetchResult.booking_url,
      latest_ota_breakdown: fetchResult.ota_breakdown,
      last_checked_at: nowIso,
    })
    .eq("id", tracker.id)
    .select("*")
    .single<HotelTracker>();

  if (updateError || !updatedHotel) {
    throw new Error(
      `숙소 트래커 업데이트 실패: ${updateError?.message ?? "unknown error"}`
    );
  }

  const evaluator = options?.evaluateAlert ?? evaluateAndSendHotelAlert;
  const alertTriggered = await evaluator({
    previousTracker: tracker,
    updatedTracker: updatedHotel,
    snapshot,
    purpose,
  });

  const quota = await getQuotaStatus();

  return {
    hotel: updatedHotel,
    snapshot,
    alert_triggered: alertTriggered,
    quota,
  };
}
