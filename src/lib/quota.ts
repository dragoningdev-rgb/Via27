import "server-only";

import { getKstMonthKey } from "@/lib/format";
import { getSupabaseAdmin } from "@/lib/supabase";
import type {
  ApiUsagePurpose,
  QuotaHealthStatus,
  QuotaStatus,
  SerpApiEngine,
} from "@/types/database";

const DEFAULT_MONTHLY_LIMIT = 250;
const DEFAULT_RESERVE_MANUAL = 15;

export class QuotaExceededError extends Error {
  public readonly code = "QUOTA_EXCEEDED" as const;
  public readonly quota: QuotaStatus;

  constructor(quota: QuotaStatus, message = "이번 달 SerpApi 호출 한도에 도달했습니다.") {
    super(message);
    this.name = "QuotaExceededError";
    this.quota = quota;
  }
}

/**
 * Compute the current KST ("Asia/Seoul") calendar month boundary
 * as a UTC ISO timestamp (e.g. "2026-12-01T00:00:00+09:00" -> UTC ISO).
 */
export function getKstMonthWindow(now: Date = new Date()): {
  month_kst: string;
  startUtcIso: string;
} {
  const monthKst = getKstMonthKey(now);
  const startUtcIso = new Date(`${monthKst}-01T00:00:00+09:00`).toISOString();
  return { month_kst: monthKst, startUtcIso };
}

function computeQuotaHealth(used: number, limit: number): QuotaHealthStatus {
  if (limit <= 0) return "danger";
  const ratio = used / limit;
  if (ratio >= 0.9) return "danger";
  if (ratio >= 0.7) return "warn";
  return "ok";
}

interface UsageRow {
  engine: SerpApiEngine;
  purpose: ApiUsagePurpose;
}

interface SettingsQuotaRow {
  monthly_quota_limit: number;
  quota_reserve_manual: number;
}

/**
 * Aggregate api_usage_logs for the current KST calendar month against app_settings.
 */
export async function getQuotaStatus(now: Date = new Date()): Promise<QuotaStatus> {
  const supabase = getSupabaseAdmin();
  const { month_kst, startUtcIso } = getKstMonthWindow(now);

  const [settingsResult, usageResult] = await Promise.all([
    supabase
      .from("app_settings")
      .select("monthly_quota_limit, quota_reserve_manual")
      .eq("id", 1)
      .maybeSingle<SettingsQuotaRow>(),
    supabase
      .from("api_usage_logs")
      .select("engine, purpose")
      .gte("created_at", startUtcIso),
  ]);

  if (settingsResult.error) {
    console.error("[getQuotaStatus] app_settings error:", {
      code: settingsResult.error.code,
      message: settingsResult.error.message,
      hint: settingsResult.error.hint,
    });
    throw new Error(
      `Failed to load app_settings (${settingsResult.error.code ?? "DB_ERROR"}): ${settingsResult.error.message}`
    );
  }
  if (usageResult.error) {
    console.error("[getQuotaStatus] api_usage_logs error:", {
      code: usageResult.error.code,
      message: usageResult.error.message,
      hint: usageResult.error.hint,
    });
    throw new Error(
      `Failed to load api_usage_logs (${usageResult.error.code ?? "DB_ERROR"}): ${usageResult.error.message}`
    );
  }

  const limit = settingsResult.data?.monthly_quota_limit ?? DEFAULT_MONTHLY_LIMIT;
  const reserveManual =
    settingsResult.data?.quota_reserve_manual ?? DEFAULT_RESERVE_MANUAL;

  const rows = (usageResult.data ?? []) as UsageRow[];
  const byEngine = {
    google_flights: 0,
    google_hotels: 0,
  };
  const byPurpose = {
    cron: 0,
    manual: 0,
    discovery: 0,
  };

  for (const row of rows) {
    if (row.engine === "google_flights") byEngine.google_flights += 1;
    if (row.engine === "google_hotels") byEngine.google_hotels += 1;

    if (row.purpose === "cron") byPurpose.cron += 1;
    if (row.purpose === "manual") byPurpose.manual += 1;
    if (row.purpose === "discovery") byPurpose.discovery += 1;
  }

  const used = rows.length;
  const remainingTotal = Math.max(0, limit - used);
  const remainingCron = Math.max(0, limit - reserveManual - used);

  return {
    month_kst,
    used,
    limit,
    reserve_manual: reserveManual,
    remaining_total: remainingTotal,
    remaining_cron: remainingCron,
    status: computeQuotaHealth(used, limit),
    by_engine: byEngine,
    by_purpose: byPurpose,
  };
}

/**
 * Enforce Quota Shield limits before calling SerpApi:
 * - cron: used < limit - reserve_manual (default < 235)
 * - manual / discovery: used < limit (default < 250)
 */
export async function assertQuotaAvailable(
  purpose: ApiUsagePurpose
): Promise<QuotaStatus> {
  const quota = await getQuotaStatus();

  if (purpose === "cron") {
    if (quota.used >= quota.limit - quota.reserve_manual) {
      throw new QuotaExceededError(
        quota,
        "자동 조회 쿼터 한도(수동 예약분 제외)에 도달하여 자동 조회가 중지되었습니다."
      );
    }
  } else if (quota.used >= quota.limit) {
    throw new QuotaExceededError(
      quota,
      "이번 달 SerpApi 무료 한도(250회)에 도달했습니다."
    );
  }

  return quota;
}

export interface LogApiUsageInput {
  engine: SerpApiEngine;
  purpose: ApiUsagePurpose;
  trackerId?: string | null;
  httpStatus?: number | null;
  success: boolean;
  errorMessage?: string | null;
}

/**
 * Record every SerpApi call in api_usage_logs for KST monthly quota tracking.
 */
export async function logApiUsage(input: LogApiUsageInput): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("api_usage_logs").insert({
    engine: input.engine,
    purpose: input.purpose,
    tracker_id: input.trackerId ?? null,
    http_status: input.httpStatus ?? null,
    success: input.success,
    error_message: input.errorMessage ?? null,
  });

  if (error) {
    console.error("[logApiUsage] Failed to insert api_usage_logs:", error);
  }
}
