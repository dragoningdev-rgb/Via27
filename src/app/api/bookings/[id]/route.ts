import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getSupabaseAdmin } from "@/lib/supabase";
import type { BookingMilestone } from "@/types/database";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

const uuidSchema = z.string().uuid();

const patchBookingSchema = z
  .object({
    category: z.enum(["train", "ferry", "activity", "flight", "other"]).optional(),
    title: z.string().trim().min(1).max(180).optional(),
    route_or_location: z
      .string()
      .trim()
      .max(180)
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v)),
    open_date: z
      .string()
      .trim()
      .refine((v) => !Number.isNaN(Date.parse(v)), "유효한 오픈 일시를 입력해 주세요.")
      .optional(),
    booking_url: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v))
      .refine((v) => v === undefined || v === null || /^https?:\/\//i.test(v), {
        message: "예매 URL은 http:// 또는 https://로 시작해야 합니다.",
      }),
    plan_b_notes: z
      .string()
      .trim()
      .max(600)
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v)),
    status: z.enum(["waiting", "open_today", "completed", "canceled"]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "수정할 항목이 필요합니다.",
  });

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "유효하지 않은 예매 ID입니다." },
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

  const parsed = patchBookingSchema.safeParse(body);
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
      .from("booking_milestones")
      .update(parsed.data)
      .eq("id", id)
      .select("*")
      .maybeSingle<BookingMilestone>();

    if (error) {
      throw new Error(error.message);
    }
    if (!data) {
      return NextResponse.json(
        { error: "NOT_FOUND", message: "예매 일정을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ booking: data });
  } catch (error) {
    console.error("[PATCH /api/bookings/[id]] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "예매 일정 수정에 실패했습니다." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "유효하지 않은 예매 ID입니다." },
      { status: 400 }
    );
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("booking_milestones")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle<{ id: string }>();

    if (error) {
      throw new Error(error.message);
    }
    if (!data) {
      return NextResponse.json(
        { error: "NOT_FOUND", message: "예매 일정을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("[DELETE /api/bookings/[id]] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "예매 일정 삭제에 실패했습니다." },
      { status: 500 }
    );
  }
}
