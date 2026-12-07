import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getSupabaseAdmin } from "@/lib/supabase";
import { getTelegramConfigSummary } from "@/lib/telegram";
import type { AppSettings } from "@/types/database";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

const patchSettingsSchema = z
  .object({
    trip_name: z.string().trim().min(1).max(120).optional(),
    trip_start_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    trip_end_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    free_cancel_deadline: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    monthly_quota_limit: z.number().int().min(10).max(10000).optional(),
    quota_reserve_manual: z.number().int().min(0).max(1000).optional(),
    default_flight_drop_threshold_krw: z.number().int().min(0).optional(),
    default_hotel_drop_threshold_krw: z.number().int().min(0).optional(),
    all_time_low_min_diff_krw: z.number().int().min(0).optional(),
    telegram_alerts_enabled: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "수정할 설정 항목이 필요합니다.",
  });

export async function GET() {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("app_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle<AppSettings>();

    if (error) {
      throw new Error(error.message);
    }
    if (!data) {
      return NextResponse.json(
        { error: "NOT_FOUND", message: "전역 설정 데이터가 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      settings: data,
      telegram: getTelegramConfigSummary(),
    });
  } catch (error) {
    console.error("[GET /api/settings] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "설정을 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "요청 JSON 형식이 올바르지 않습니다." },
      { status: 400 }
    );
  }

  const parsed = patchSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: "설정 입력 값을 확인해 주세요.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("app_settings")
      .update(parsed.data)
      .eq("id", 1)
      .select("*")
      .single<AppSettings>();

    if (error) {
      throw new Error(error.message);
    }

    return NextResponse.json({ settings: data });
  } catch (error) {
    console.error("[PATCH /api/settings] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "설정 저장에 실패했습니다." },
      { status: 500 }
    );
  }
}
