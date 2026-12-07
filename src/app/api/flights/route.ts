import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { normalizeFlightNumber } from "@/lib/serpapi";
import { getSupabaseAdmin } from "@/lib/supabase";
import type {
  FlightDirection,
  FlightTracker,
  FlightWithSnapshots,
  PriceSnapshot,
} from "@/types/database";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

const DIRECTION_ORDER: Record<FlightDirection, number> = {
  outbound: 0,
  inbound: 1,
  other: 2,
};

const createFlightSchema = z.object({
  label: z.string().trim().min(1, "라벨을 입력해 주세요.").max(100),
  direction: z.enum(["outbound", "inbound", "other"]),
  departure_id: z
    .string()
    .trim()
    .length(3, "출발 공항 코드는 3자리여야 합니다.")
    .transform((s) => s.toUpperCase()),
  arrival_id: z
    .string()
    .trim()
    .length(3, "도착 공항 코드는 3자리여야 합니다.")
    .transform((s) => s.toUpperCase()),
  departure_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD 형식의 날짜를 입력해 주세요."),
  airline_code: z
    .string()
    .trim()
    .min(2)
    .max(3)
    .default("KE")
    .transform((s) => s.toUpperCase()),
  flight_number: z
    .string()
    .trim()
    .min(3, "편명을 입력해 주세요.")
    .max(12)
    .transform((s) => normalizeFlightNumber(s)),
  travel_class: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  booked_fare_class: z
    .string()
    .trim()
    .max(10)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v ?? null)),
  booked_price_krw: z.number().int().min(0).nullable().optional(),
  target_price_krw: z.number().int().min(0).nullable().optional(),
  alert_drop_threshold_krw: z.number().int().min(0).default(50000),
  check_interval_hours: z
    .union([z.literal(12), z.literal(24), z.literal(48)])
    .default(12),
  memo: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v ?? null)),
});

export async function GET(request: NextRequest) {
  try {
    const includeSnapshotsParam =
      request.nextUrl.searchParams.get("include_snapshots");
    const includeSnapshots = includeSnapshotsParam !== "false";

    const supabase = getSupabaseAdmin();
    const { data: rawFlights, error: flightsError } = await supabase
      .from("flight_trackers")
      .select("*")
      .order("departure_date", { ascending: true });

    if (flightsError) {
      console.error("[GET /api/flights] Supabase query error:", {
        code: flightsError.code,
        message: flightsError.message,
        details: flightsError.details,
        hint: flightsError.hint,
      });
      if (flightsError.code === "42501") {
        return NextResponse.json(
          {
            error: "DB_PERMISSION_DENIED",
            code: flightsError.code,
            message:
              "Supabase service_role 테이블 권한이 없습니다 (42501). supabase/migrations/002_grant_service_role.sql을 실행해 주세요.",
          },
          { status: 500 }
        );
      }
      throw new Error(`${flightsError.code ?? "DB_ERROR"}: ${flightsError.message}`);
    }

    const flights = ((rawFlights ?? []) as FlightTracker[]).sort((a, b) => {
      const dirDiff = DIRECTION_ORDER[a.direction] - DIRECTION_ORDER[b.direction];
      if (dirDiff !== 0) return dirDiff;
      return a.departure_date.localeCompare(b.departure_date);
    });

    if (!includeSnapshots || flights.length === 0) {
      const result: FlightWithSnapshots[] = flights.map((f) => ({
        ...f,
        snapshots: [],
      }));
      return NextResponse.json({ flights: result });
    }

    const snapshotResults = await Promise.all(
      flights.map((flight) =>
        supabase
          .from("price_snapshots")
          .select("*")
          .eq("tracker_type", "flight")
          .eq("tracker_id", flight.id)
          .order("fetched_at", { ascending: false })
          .limit(60)
      )
    );

    const flightsWithSnapshots: FlightWithSnapshots[] = flights.map(
      (flight, index) => {
        const snapRes = snapshotResults[index];
        const snapshots = snapRes?.error
          ? []
          : ((snapRes?.data ?? []) as PriceSnapshot[]);
        return {
          ...flight,
          snapshots,
        };
      }
    );

    return NextResponse.json({ flights: flightsWithSnapshots });
  } catch (error) {
    console.error("[GET /api/flights] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "항공권 목록을 불러오지 못했습니다." },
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

  const parsed = createFlightSchema.safeParse(body);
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
      .insert(parsed.data)
      .select("*")
      .single<FlightTracker>();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          {
            error: "DUPLICATE_FLIGHT",
            message: "동일한 노선/날짜/편명/좌석 등급의 트래커가 이미 존재합니다.",
          },
          { status: 409 }
        );
      }
      throw new Error(error.message);
    }

    return NextResponse.json({ flight: data }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/flights] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "항공권 트래커 생성에 실패했습니다." },
      { status: 500 }
    );
  }
}
