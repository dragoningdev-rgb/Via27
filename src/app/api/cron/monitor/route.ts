import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import { checkFlightTracker, checkHotelTracker } from "@/lib/monitor";
import { getQuotaStatus, QuotaExceededError } from "@/lib/quota";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  formatBookingMilestoneAlertMessage,
  sendTelegramHtml,
} from "@/lib/telegram";
import type {
  BookingMilestone,
  FlightTracker,
  HotelTracker,
} from "@/types/database";

export const maxDuration = 60;
export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

const BATCH_SIZE = 3;
const GRACE_HOURS = 0.5;

function verifyCronSecret(authHeader: string | null): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || !authHeader) return false;

  const prefix = "Bearer ";
  if (!authHeader.startsWith(prefix)) return false;

  const token = authHeader.slice(prefix.length).trim();
  if (!token) return false;

  const tokenDigest = createHash("sha256").update(token, "utf8").digest();
  const secretDigest = createHash("sha256").update(secret, "utf8").digest();
  return timingSafeEqual(tokenDigest, secretDigest);
}

function isTrackerDue(
  lastCheckedAt: string | null,
  intervalHours: number,
  nowMs: number
): boolean {
  if (!lastCheckedAt) return true;
  const lastMs = Date.parse(lastCheckedAt);
  if (Number.isNaN(lastMs)) return true;
  const thresholdMs = (intervalHours - GRACE_HOURS) * 3_600_000;
  return nowMs - lastMs >= thresholdMs;
}

function formatNowKstIso(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}+09:00`;
}

interface DueItem {
  type: "flight" | "hotel";
  id: string;
  label: string;
}

const THREE_DAYS_MS = 3 * 86_400_000;

async function processBookingMilestoneAlerts(nowMs: number): Promise<number> {
  const supabase = getSupabaseAdmin();

  const { data: settings } = await supabase
    .from("app_settings")
    .select("telegram_alerts_enabled")
    .eq("id", 1)
    .maybeSingle<{ telegram_alerts_enabled: boolean }>();

  if (settings && !settings.telegram_alerts_enabled) {
    return 0;
  }

  const { data, error } = await supabase
    .from("booking_milestones")
    .select("*")
    .in("status", ["waiting", "open_today"])
    .or("alert_d3_sent.eq.false,alert_day_sent.eq.false")
    .order("open_date", { ascending: true });

  if (error) {
    console.error("[cron] booking_milestones query failed:", error.message);
    return 0;
  }

  const milestones = (data ?? []) as BookingMilestone[];
  let sentCount = 0;

  for (const milestone of milestones) {
    const openMs = Date.parse(milestone.open_date);
    if (Number.isNaN(openMs)) continue;
    const diffMs = openMs - nowMs;

    // 1. Open today (NOW >= open_date)
    if (diffMs <= 0 && !milestone.alert_day_sent) {
      const html = formatBookingMilestoneAlertMessage(milestone, "open_today");
      const res = await sendTelegramHtml(html);
      if (res.ok) {
        await supabase
          .from("booking_milestones")
          .update({ alert_day_sent: true, status: "open_today" })
          .eq("id", milestone.id);
        sentCount += 1;
      }
      continue;
    }

    // 2. D-3 advance reminder (0 < open_date - NOW <= 3 days)
    if (diffMs > 0 && diffMs <= THREE_DAYS_MS && !milestone.alert_d3_sent) {
      const html = formatBookingMilestoneAlertMessage(milestone, "d3");
      const res = await sendTelegramHtml(html);
      if (res.ok) {
        await supabase
          .from("booking_milestones")
          .update({ alert_d3_sent: true })
          .eq("id", milestone.id);
        sentCount += 1;
      }
    }
  }

  return sentCount;
}

export async function POST(request: NextRequest) {
  if (!verifyCronSecret(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const now = new Date();
  const nowMs = now.getTime();
  const runAtKst = formatNowKstIso(now);

  try {
    // Booking milestone alerts cost 0 SerpApi calls — always run regardless of SerpApi quota
    const milestoneAlertsSent = await processBookingMilestoneAlerts(nowMs);

    const initialQuota = await getQuotaStatus(now);
    if (initialQuota.remaining_cron <= 0) {
      return NextResponse.json({
        run_at_kst: runAtKst,
        quota_halted: true,
        checked_flights: 0,
        checked_hotels: 0,
        alerts_sent: 0,
        milestone_alerts_sent: milestoneAlertsSent,
        errors: [],
        quota: initialQuota,
      });
    }

    const supabase = getSupabaseAdmin();
    const [flightsRes, hotelsRes] = await Promise.all([
      supabase
        .from("flight_trackers")
        .select("id, label, flight_number, check_interval_hours, last_checked_at")
        .eq("is_active", true)
        .order("last_checked_at", { ascending: true, nullsFirst: true }),
      supabase
        .from("hotel_trackers")
        .select("id, name, check_interval_hours, last_checked_at")
        .eq("is_active", true)
        .order("last_checked_at", { ascending: true, nullsFirst: true }),
    ]);

    if (flightsRes.error) {
      throw new Error(`항공권 목록 조회 실패: ${flightsRes.error.message}`);
    }
    if (hotelsRes.error) {
      throw new Error(`숙소 목록 조회 실패: ${hotelsRes.error.message}`);
    }

    const dueFlights: DueItem[] = (
      (flightsRes.data ?? []) as Pick<
        FlightTracker,
        "id" | "label" | "flight_number" | "check_interval_hours" | "last_checked_at"
      >[]
    )
      .filter((f) => isTrackerDue(f.last_checked_at, f.check_interval_hours, nowMs))
      .map((f) => ({
        type: "flight",
        id: f.id,
        label: `${f.flight_number} (${f.label})`,
      }));

    const dueHotels: DueItem[] = (
      (hotelsRes.data ?? []) as Pick<
        HotelTracker,
        "id" | "name" | "check_interval_hours" | "last_checked_at"
      >[]
    )
      .filter((h) => isTrackerDue(h.last_checked_at, h.check_interval_hours, nowMs))
      .map((h) => ({
        type: "hotel",
        id: h.id,
        label: h.name,
      }));

    // Flights prioritized before hotels
    const queue: DueItem[] = [...dueFlights, ...dueHotels];

    let checkedFlights = 0;
    let checkedHotels = 0;
    let alertsSent = 0;
    let quotaHalted = false;
    const errors: { type: "flight" | "hotel"; id: string; label: string; error: string }[] = [];

    let cursor = 0;
    while (cursor < queue.length) {
      const currentQuota = await getQuotaStatus();
      if (currentQuota.remaining_cron <= 0) {
        quotaHalted = true;
        break;
      }

      const batchSize = Math.min(BATCH_SIZE, currentQuota.remaining_cron);
      const batch = queue.slice(cursor, cursor + batchSize);
      cursor += batch.length;

      const settled = await Promise.allSettled(
        batch.map(async (item) => {
          if (item.type === "flight") {
            const res = await checkFlightTracker(item.id, "cron");
            return { item, alertTriggered: res.alert_triggered };
          }
          const res = await checkHotelTracker(item.id, "cron");
          return { item, alertTriggered: res.alert_triggered };
        })
      );

      for (let i = 0; i < settled.length; i += 1) {
        const outcome = settled[i];
        const item = batch[i];
        if (!outcome || !item) continue;

        if (outcome.status === "fulfilled") {
          if (item.type === "flight") checkedFlights += 1;
          else checkedHotels += 1;
          if (outcome.value.alertTriggered) alertsSent += 1;
        } else {
          const reason = outcome.reason;
          if (reason instanceof QuotaExceededError) {
            quotaHalted = true;
          } else {
            errors.push({
              type: item.type,
              id: item.id,
              label: item.label,
              error: reason instanceof Error ? reason.message : "Unknown error",
            });
          }
        }
      }

      if (quotaHalted) break;
    }

    const finalQuota = await getQuotaStatus();
    return NextResponse.json({
      run_at_kst: runAtKst,
      quota_halted: quotaHalted,
      checked_flights: checkedFlights,
      checked_hotels: checkedHotels,
      alerts_sent: alertsSent,
      milestone_alerts_sent: milestoneAlertsSent,
      errors,
      quota: finalQuota,
    });
  } catch (error) {
    console.error("[POST /api/cron/monitor] Fatal error:", error);
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message:
          error instanceof Error ? error.message : "크론 실행 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}
