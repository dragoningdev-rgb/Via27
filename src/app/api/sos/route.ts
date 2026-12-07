import { NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabase";
import type { SosContact } from "@/types/database";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

export async function GET() {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("sos_contacts")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) {
      console.error("[GET /api/sos] Supabase error:", error);
      throw new Error(error.message);
    }

    return NextResponse.json({
      contacts: (data ?? []) as SosContact[],
    });
  } catch (error) {
    console.error("[GET /api/sos] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "비상 연락망을 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}
