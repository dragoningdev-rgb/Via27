import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getSupabaseAdmin } from "@/lib/supabase";
import type { FlightTracker } from "@/types/database";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

const uuidSchema = z.string().uuid();

const patchFlightSchema = z
  .object({
    label: z.string().trim().min(1).max(100).optional(),
    booked_fare_class: z
      .string()
      .trim()
      .max(10)
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v)),
    booked_price_krw: z.number().int().min(0).nullable().optional(),
    target_price_krw: z.number().int().min(0).nullable().optional(),
    alert_drop_threshold_krw: z.number().int().min(0).optional(),
    check_interval_hours: z
      .union([z.literal(12), z.literal(24), z.literal(48)])
      .optional(),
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
  });

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "유효하지 않은 항공권 ID입니다." },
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

  const parsed = patchFlightSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: "입력 값을 확인해 주세요.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("flight_trackers")
      .update(parsed.data)
      .eq("id", id)
      .select("*")
      .maybeSingle<FlightTracker>();

    if (error) {
      throw new Error(error.message);
    }
    if (!data) {
      return NextResponse.json(
        { error: "NOT_FOUND", message: "항공권 트래커를 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ flight: data });
  } catch (error) {
    console.error("[PATCH /api/flights/[id]] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "항공권 설정 저장에 실패했습니다." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "유효하지 않은 항공권 ID입니다." },
      { status: 400 }
    );
  }

  try {
    const supabase = getSupabaseAdmin();

    const { error: snapError } = await supabase
      .from("price_snapshots")
      .delete()
      .eq("tracker_type", "flight")
      .eq("tracker_id", id);

    if (snapError) {
      throw new Error(snapError.message);
    }

    const { data: deleted, error: deleteError } = await supabase
      .from("flight_trackers")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle<{ id: string }>();

    if (deleteError) {
      throw new Error(deleteError.message);
    }
    if (!deleted) {
      return NextResponse.json(
        { error: "NOT_FOUND", message: "항공권 트래커를 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("[DELETE /api/flights/[id]] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "항공권 트래커 삭제에 실패했습니다." },
      { status: 500 }
    );
  }
}
