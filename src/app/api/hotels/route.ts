import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { diffCalendarDays } from "@/lib/format";
import { getSupabaseAdmin } from "@/lib/supabase";
import type {
  HotelCity,
  HotelTracker,
  HotelWithSnapshots,
  PriceSnapshot,
} from "@/types/database";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

const VALID_CITIES = new Set<string>(["나폴리", "안시", "파리", "기타"]);

const createHotelSchema = z
  .object({
    city: z.enum(["나폴리", "안시", "파리", "기타"]),
    custom_city_name: z
      .string()
      .trim()
      .max(60)
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v ?? null)),
    name: z.string().trim().min(1, "숙소 이름을 입력해 주세요.").max(200),
    property_token: z.string().trim().min(1, "property_token이 필요합니다."),
    check_in_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "체크인 날짜 형식이 올바르지 않습니다."),
    check_out_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "체크아웃 날짜 형식이 올바르지 않습니다."),
    adults: z.number().int().min(1).max(8).default(2),
    thumbnail_url: z.string().url().nullable().optional().catch(null),
    star_rating: z.string().trim().max(40).nullable().optional(),
    review_score: z.number().min(0).max(5).nullable().optional(),
    review_count: z.number().int().min(0).nullable().optional(),
    initial_price_krw: z.number().int().min(0).nullable().optional(),
    booked_price_krw: z.number().int().min(0).nullable().optional(),
    target_price_krw: z.number().int().min(0).nullable().optional(),
    alert_drop_threshold_krw: z.number().int().min(0).default(30000),
    check_interval_hours: z.union([z.literal(24), z.literal(48)]).default(48),
    memo: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v ?? null)),
  })
  .refine((data) => data.check_out_date > data.check_in_date, {
    message: "체크아웃 날짜는 체크인 날짜보다 이후여야 합니다.",
    path: ["check_out_date"],
  });

export async function GET(request: NextRequest) {
  try {
    const cityParam = request.nextUrl.searchParams.get("city");
    const includeSnapshots =
      request.nextUrl.searchParams.get("include_snapshots") !== "false";

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("hotel_trackers")
      .select("*")
      .order("check_in_date", { ascending: true })
      .order("created_at", { ascending: false });

    if (cityParam && cityParam !== "all" && VALID_CITIES.has(cityParam)) {
      query = query.eq("city", cityParam as HotelCity);
    }

    const { data: rawHotels, error: hotelsError } = await query;

    if (hotelsError) {
      console.error("[GET /api/hotels] Supabase query error:", {
        code: hotelsError.code,
        message: hotelsError.message,
        hint: hotelsError.hint,
      });
      throw new Error(hotelsError.message);
    }

    const hotels = (rawHotels ?? []) as HotelTracker[];

    if (!includeSnapshots || hotels.length === 0) {
      const result: HotelWithSnapshots[] = hotels.map((h) => ({
        ...h,
        snapshots: [],
      }));
      return NextResponse.json({ hotels: result });
    }

    const snapshotResults = await Promise.all(
      hotels.map((hotel) =>
        supabase
          .from("price_snapshots")
          .select("*")
          .eq("tracker_type", "hotel")
          .eq("tracker_id", hotel.id)
          .order("fetched_at", { ascending: false })
          .limit(60)
      )
    );

    const hotelsWithSnapshots: HotelWithSnapshots[] = hotels.map(
      (hotel, index) => {
        const snapRes = snapshotResults[index];
        const snapshots = snapRes?.error
          ? []
          : ((snapRes?.data ?? []) as PriceSnapshot[]);
        return {
          ...hotel,
          snapshots,
        };
      }
    );

    return NextResponse.json({ hotels: hotelsWithSnapshots });
  } catch (error) {
    console.error("[GET /api/hotels] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "숙소 목록을 불러오지 못했습니다." },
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

  const parsed = createHotelSchema.safeParse(body);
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

  const { initial_price_krw, ...rest } = parsed.data;
  const nights = Math.max(
    1,
    diffCalendarDays(rest.check_in_date, rest.check_out_date)
  );
  const seededPrice =
    typeof initial_price_krw === "number" && initial_price_krw > 0
      ? initial_price_krw
      : null;
  const seededPerNight =
    seededPrice !== null ? Math.round(seededPrice / nights) : null;

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("hotel_trackers")
      .insert({
        ...rest,
        latest_price_krw: seededPrice,
        latest_price_per_night_krw: seededPerNight,
        lowest_price_krw: seededPrice,
        last_checked_at: null,
      })
      .select("*")
      .single<HotelTracker>();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          {
            error: "DUPLICATE_HOTEL",
            message:
              "동일한 숙소, 일정 및 인원으로 이미 워치리스트에 등록되어 있습니다.",
          },
          { status: 409 }
        );
      }
      throw new Error(error.message);
    }

    return NextResponse.json({ hotel: data }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/hotels] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "숙소 등록에 실패했습니다." },
      { status: 500 }
    );
  }
}
