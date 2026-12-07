import { NextResponse } from "next/server";

import { getSessionCookieOptions } from "@/lib/auth";

export async function POST() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set({
    ...getSessionCookieOptions(0),
    value: "",
  });
  return response;
}
