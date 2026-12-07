import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  assertQuotaAvailable,
  getQuotaStatus,
  logApiUsage,
  QuotaExceededError,
} from "@/lib/quota";
import { searchHotelsFromSerpApi, SerpApiFetchError } from "@/lib/serpapi";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";
export const maxDuration = 60;

const searchHotelSchema = z
  .object({
    city: z.enum(["나폴리", "안시", "파리", "기타"]),
    query: z
      .string()
      .trim()
      .min(2, "숙소 이름 또는 키워드를 2자 이상 입력해 주세요.")
      .max(120),
    check_in_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "체크인 날짜 형식이 올바르지 않습니다."),
    check_out_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "체크아웃 날짜 형식이 올바르지 않습니다."),
    adults: z.number().int().min(1).max(8).default(2),
  })
  .refine((data) => data.check_out_date > data.check_in_date, {
    message: "체크아웃 날짜는 체크인 날짜보다 이후여야 합니다.",
    path: ["check_out_date"],
  });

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

  const parsed = searchHotelSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message;
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: firstIssue ?? "검색 조건을 확인해 주세요.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  try {
    await assertQuotaAvailable("discovery");
  } catch (error) {
    if (error instanceof QuotaExceededError) {
      return NextResponse.json(
        {
          error: "QUOTA_EXCEEDED",
          quota: error.quota,
          message: error.message,
        },
        { status: 429 }
      );
    }
    throw error;
  }

  try {
    const result = await searchHotelsFromSerpApi(parsed.data);
    await logApiUsage({
      engine: "google_hotels",
      purpose: "discovery",
      trackerId: null,
      httpStatus: result.httpStatus,
      success: true,
    });

    const quota = await getQuotaStatus();
    return NextResponse.json({
      candidates: result.candidates,
      quota,
    });
  } catch (error) {
    const httpStatus =
      error instanceof SerpApiFetchError ? error.httpStatus : null;
    const errorMessage =
      error instanceof Error ? error.message : "Unknown SerpApi error";

    await logApiUsage({
      engine: "google_hotels",
      purpose: "discovery",
      trackerId: null,
      httpStatus,
      success: false,
      errorMessage,
    });

    if (error instanceof SerpApiFetchError) {
      return NextResponse.json(
        { error: "SERPAPI_ERROR", message: error.message },
        { status: 502 }
      );
    }

    console.error("[POST /api/hotels/search] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "숙소 검색 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
