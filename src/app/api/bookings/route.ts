import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getSupabaseAdmin } from "@/lib/supabase";
import type { BookingMilestone } from "@/types/database";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

const createBookingSchema = z.object({
  category: z.enum(["train", "ferry", "activity", "flight", "other"]),
  title: z.string().trim().min(1, "예매 항목 이름을 입력해 주세요.").max(180),
  route_or_location: z
    .string()
    .trim()
    .max(180)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v ?? null)),
  open_date: z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(Date.parse(v)), "유효한 오픈 일시를 입력해 주세요."),
  booking_url: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v ?? null))
    .refine((v) => v === null || /^https?:\/\//i.test(v), {
      message: "예매 URL은 http:// 또는 https://로 시작해야 합니다.",
    }),
  plan_b_notes: z
    .string()
    .trim()
    .max(600)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v ?? null)),
  status: z
    .enum(["waiting", "open_today", "completed", "canceled"])
    .default("waiting"),
});

export async function GET() {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("booking_milestones")
      .select("*")
      .order("open_date", { ascending: true });

    if (error) {
      console.error("[GET /api/bookings] Supabase error:", error);
      throw new Error(error.message);
    }

    return NextResponse.json({
      bookings: (data ?? []) as BookingMilestone[],
    });
  } catch (error) {
    console.error("[GET /api/bookings] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "예매 캘린더를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "요청 JSON 형식이 올바르지 않습니다." },
      { status: 400 }
    );
  }

  const parsed = createBookingSchema.safeParse(body);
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
      .insert(parsed.data)
      .select("*")
      .single<BookingMilestone>();

    if (error || !data) {
      if (error?.code === "23505") {
        return NextResponse.json(
          {
            error: "DUPLICATE_BOOKING",
            message: "동일한 제목과 오픈 일시의 예매 일정이 이미 존재합니다.",
          },
          { status: 409 }
        );
      }
      throw new Error(error?.message ?? "Failed to create booking milestone");
    }

    return NextResponse.json({ booking: data }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/bookings] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "예매 일정 등록에 실패했습니다." },
      { status: 500 }
    );
  }
}
