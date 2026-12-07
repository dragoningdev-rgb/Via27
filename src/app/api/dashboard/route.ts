import { NextResponse } from "next/server";

import { getQuotaStatus } from "@/lib/quota";
import { getSupabaseAdmin } from "@/lib/supabase";
import type {
  AlertLog,
  AppSettings,
  BookingMilestone,
  DashboardPayload,
  FlightDirection,
  FlightTracker,
  FlightWithSnapshots,
  HotelTracker,
  PriceSnapshot,
  ScrappedLink,
} from "@/types/database";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

const DIRECTION_ORDER: Record<FlightDirection, number> = {
  outbound: 0,
  inbound: 1,
  other: 2,
};

export async function GET() {
  try {
    const supabase = getSupabaseAdmin();

    const [
      settingsRes,
      quota,
      flightsRes,
      hotelsRes,
      alertsRes,
      bookingsRes,
      scrapsRes,
    ] = await Promise.all([
      supabase
        .from("app_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle<AppSettings>(),
      getQuotaStatus(),
      supabase
        .from("flight_trackers")
        .select("*")
        .order("departure_date", { ascending: true }),
      supabase
        .from("hotel_trackers")
        .select("*")
        .order("check_in_date", { ascending: true })
        .order("created_at", { ascending: false }),
      supabase
        .from("alert_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(8),
      supabase
        .from("booking_milestones")
        .select("*")
        .in("status", ["waiting", "open_today"])
        .order("open_date", { ascending: true })
        .limit(4),
      supabase
        .from("scrapped_links")
        .select("*")
        .eq("vote_user_a", "want")
        .eq("vote_user_b", "want")
        .order("is_final_confirmed", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

    if (settingsRes.error) {
      throw new Error(`app_settings 조회 실패: ${settingsRes.error.message}`);
    }
    if (flightsRes.error) {
      throw new Error(`flight_trackers 조회 실패: ${flightsRes.error.message}`);
    }
    if (hotelsRes.error) {
      throw new Error(`hotel_trackers 조회 실패: ${hotelsRes.error.message}`);
    }
    if (alertsRes.error) {
      throw new Error(`alert_logs 조회 실패: ${alertsRes.error.message}`);
    }

    const flights = ((flightsRes.data ?? []) as FlightTracker[]).sort((a, b) => {
      const dirDiff = DIRECTION_ORDER[a.direction] - DIRECTION_ORDER[b.direction];
      if (dirDiff !== 0) return dirDiff;
      return a.departure_date.localeCompare(b.departure_date);
    });

    const snapshotResults = await Promise.all(
      flights.map((flight) =>
        supabase
          .from("price_snapshots")
          .select("*")
          .eq("tracker_type", "flight")
          .eq("tracker_id", flight.id)
          .order("fetched_at", { ascending: false })
          .limit(14)
      )
    );

    const flightsWithSparkline: FlightWithSnapshots[] = flights.map(
      (flight, idx) => {
        const snapRes = snapshotResults[idx];
        const snapshots = snapRes?.error
          ? []
          : ((snapRes?.data ?? []) as PriceSnapshot[]);
        return { ...flight, snapshots };
      }
    );

    const fallbackSettings: AppSettings = settingsRes.data ?? {
      id: 1,
      trip_name: "2027 유럽 여행 (이탈리아·스위스·프랑스)",
      trip_start_date: "2027-05-23",
      trip_end_date: "2027-06-13",
      free_cancel_deadline: "2027-02-21",
      monthly_quota_limit: 250,
      quota_reserve_manual: 15,
      default_flight_drop_threshold_krw: 50000,
      default_hotel_drop_threshold_krw: 30000,
      all_time_low_min_diff_krw: 10000,
      telegram_alerts_enabled: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const payload: DashboardPayload = {
      settings: fallbackSettings,
      quota,
      flights: flightsWithSparkline,
      hotels: (hotelsRes.data ?? []) as HotelTracker[],
      recent_alerts: (alertsRes.data ?? []) as AlertLog[],
      upcoming_bookings: bookingsRes.error
        ? []
        : ((bookingsRes.data ?? []) as BookingMilestone[]),
      matched_scraps: scrapsRes.error
        ? []
        : ((scrapsRes.data ?? []) as ScrappedLink[]),
    };

    return NextResponse.json(payload);
  } catch (error) {
    console.error("[GET /api/dashboard] Error:", error);
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message: "대시보드 데이터를 불러오지 못했습니다.",
      },
      { status: 500 }
    );
  }
}
