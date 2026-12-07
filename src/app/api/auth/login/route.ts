import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  checkLoginRateLimit,
  clearFailedLoginAttempts,
  createSessionToken,
  getSessionCookieOptions,
  recordFailedLoginAttempt,
  verifyPin,
} from "@/lib/auth";

const loginSchema = z.object({
  pin: z.string().regex(/^\d{4}$/, "4자리 숫자를 입력해 주세요."),
});

function getClientIp(request: NextRequest): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rateLimit = checkLoginRateLimit(ip);
  if (!rateLimit.allowed) {
    const retryMinutes = Math.ceil(rateLimit.retryAfterSeconds / 60);
    return NextResponse.json(
      {
        error: "RATE_LIMITED",
        message: `로그인 시도가 너무 많습니다. 약 ${retryMinutes}분 후 다시 시도해 주세요.`,
        retry_after_seconds: rateLimit.retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimit.retryAfterSeconds),
        },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "요청 형식이 올바르지 않습니다." },
      { status: 400 }
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: "4자리 숫자 PIN을 입력해 주세요.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  try {
    const isValid = await verifyPin(parsed.data.pin);
    if (!isValid) {
      recordFailedLoginAttempt(ip);
      return NextResponse.json(
        {
          error: "INVALID_PIN",
          message: "PIN 번호가 일치하지 않습니다.",
        },
        { status: 401 }
      );
    }

    clearFailedLoginAttempts(ip);
    const token = await createSessionToken();
    const response = NextResponse.json({ authenticated: true });
    response.cookies.set({
      ...getSessionCookieOptions(),
      value: token,
    });
    return response;
  } catch (error) {
    console.error("[POST /api/auth/login] Auth configuration error:", error);
    return NextResponse.json(
      {
        error: "AUTH_NOT_CONFIGURED",
        message: "서버 인증 설정(APP_PIN / SESSION_SECRET)을 확인해 주세요.",
      },
      { status: 500 }
    );
  }
}
