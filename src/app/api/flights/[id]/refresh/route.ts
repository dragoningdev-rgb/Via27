import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  checkFlightTracker,
  CooldownActiveError,
  TrackerNotFoundError,
} from "@/lib/monitor";
import { QuotaExceededError } from "@/lib/quota";
import { SerpApiFetchError } from "@/lib/serpapi";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";
export const maxDuration = 60;

const uuidSchema = z.string().uuid();

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(_request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "유효하지 않은 항공권 ID입니다." },
      { status: 400 }
    );
  }

  try {
    const result = await checkFlightTracker(id, "manual");
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof TrackerNotFoundError) {
      return NextResponse.json(
        { error: "NOT_FOUND", message: error.message },
        { status: 404 }
      );
    }

    if (error instanceof CooldownActiveError) {
      return NextResponse.json(
        {
          error: "COOLDOWN_ACTIVE",
          retry_after_seconds: error.retryAfterSeconds,
          message: error.message,
        },
        {
          status: 429,
          headers: { "Retry-After": String(error.retryAfterSeconds) },
        }
      );
    }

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

    if (error instanceof SerpApiFetchError) {
      return NextResponse.json(
        {
          error: "SERPAPI_ERROR",
          message: error.message,
        },
        { status: 502 }
      );
    }

    console.error("[POST /api/flights/[id]/refresh] Error:", error);
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message: "항공권 실시간 조회 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}
