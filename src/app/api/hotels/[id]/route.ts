import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getSupabaseAdmin } from "@/lib/supabase";
import type { HotelTracker } from "@/types/database";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

const uuidSchema = z.string().uuid();

const patchHotelSchema = z
  .object({
    city: z.enum(["나폴리", "안시", "파리", "기타"]).optional(),
    custom_city_name: z
      .string()
      .trim()
      .max(60)
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v)),
    name: z.string().trim().min(1).max(200).optional(),
    check_in_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    check_out_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    adults: z.number().int().min(1).max(8).optional(),
    booked_price_krw: z.number().int().min(0).nullable().optional(),
    target_price_krw: z.number().int().min(0).nullable().optional(),
    alert_drop_threshold_krw: z.number().int().min(0).optional(),
    check_interval_hours: z.union([z.literal(24), z.literal(48)]).optional(),
    is_active: z.boolean().optional(),
    memo: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v)),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "수정할 필드가 하나 이상 필요합니다.",
  })
  .refine(
    (data) => {
      if (data.check_in_date && data.check_out_date) {
        return data.check_out_date > data.check_in_date;
      }
      return true;
    },
    {
      message: "체크아웃 날짜는 체크인 날짜보다 이후여야 합니다.",
      path: ["check_out_date"],
    }
  );

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "유효하지 않은 숙소 ID입니다." },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "요청 JSON 형식이 올바르지 않습니다." },
      { status: 400 }
    );
  }

  const parsed = patchHotelSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message;
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: firstIssue ?? "입력 값을 확인해 주세요.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("hotel_trackers")
      .update(parsed.data)
      .eq("id", id)
      .select("*")
      .maybeSingle<HotelTracker>();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          {
            error: "DUPLICATE_HOTEL",
            message: "동일한 숙소·일정·인원 조합이 이미 등록되어 있습니다.",
          },
          { status: 409 }
        );
      }
      if (error.code === "23514") {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message: "체크아웃 날짜는 체크인 날짜보다 이후여야 합니다.",
          },
          { status: 400 }
        );
      }
      throw new Error(error.message);
    }

    if (!data) {
      return NextResponse.json(
        { error: "NOT_FOUND", message: "숙소 트래커를 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ hotel: data });
  } catch (error) {
    console.error("[PATCH /api/hotels/[id]] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "숙소 설정 저장에 실패했습니다." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "유효하지 않은 숙소 ID입니다." },
      { status: 400 }
    );
  }

  try {
    const supabase = getSupabaseAdmin();

    const { error: snapError } = await supabase
      .from("price_snapshots")
      .delete()
      .eq("tracker_type", "hotel")
      .eq("tracker_id", id);

    if (snapError) {
      throw new Error(snapError.message);
    }

    const { data: deleted, error: deleteError } = await supabase
      .from("hotel_trackers")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle<{ id: string }>();

    if (deleteError) {
      throw new Error(deleteError.message);
    }
    if (!deleted) {
      return NextResponse.json(
        { error: "NOT_FOUND", message: "숙소 트래커를 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("[DELETE /api/hotels/[id]] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "숙소 삭제에 실패했습니다." },
      { status: 500 }
    );
  }
}
