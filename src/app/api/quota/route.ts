import { NextResponse } from "next/server";

import { getQuotaStatus } from "@/lib/quota";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

export async function GET() {
  try {
    const quota = await getQuotaStatus();
    return NextResponse.json(quota);
  } catch (error) {
    console.error("[GET /api/quota] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "API 쿼터 정보를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}
