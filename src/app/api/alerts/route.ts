import { NextResponse, type NextRequest } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabase";
import type { AlertLog } from "@/types/database";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

export async function GET(request: NextRequest) {
  try {
    const rawLimit = Number(request.nextUrl.searchParams.get("limit") ?? "50");
    const limit = Number.isFinite(rawLimit)
      ? Math.min(100, Math.max(1, Math.round(rawLimit)))
      : 50;

    const trackerType = request.nextUrl.searchParams.get("tracker_type");

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("alert_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (trackerType === "flight" || trackerType === "hotel") {
      query = query.eq("tracker_type", trackerType);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(error.message);
    }

    return NextResponse.json({
      alerts: (data ?? []) as AlertLog[],
    });
  } catch (error) {
    console.error("[GET /api/alerts] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "알림 이력을 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}
