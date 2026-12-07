import { NextResponse } from "next/server";

import { sendTelegramTestMessage } from "@/lib/telegram";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

export async function POST() {
  const result = await sendTelegramTestMessage();
  if (!result.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: result.error ?? "텔레그램 테스트 메시지 발송에 실패했습니다.",
      },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true });
}
