import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getSupabaseAdmin } from "@/lib/supabase";
import type { ScrapCity, ScrappedLink } from "@/types/database";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

const VALID_CITIES = new Set<string>([
  "전체",
  "로마",
  "남부",
  "나폴리",
  "스위스",
  "안시",
  "파리",
  "기타",
]);

const createScrapSchema = z.object({
  city: z.enum(["전체", "로마", "남부", "나폴리", "스위스", "안시", "파리", "기타"]),
  category: z.enum(["stay", "restaurant", "spot", "shopping", "tip"]),
  title: z.string().trim().min(1, "제목을 입력해 주세요.").max(160),
  url: z.string().trim().url("올바른 URL(https://...)을 입력해 주세요."),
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
    const cityParam = request.nextUrl.searchParams.get("city");
    const supabase = getSupabaseAdmin();

    let query = supabase
      .from("scrapped_links")
      .select("*")
      .order("is_final_confirmed", { ascending: false })
      .order("created_at", { ascending: false });

    if (
      cityParam &&
      cityParam !== "all" &&
      cityParam !== "전체" &&
      VALID_CITIES.has(cityParam)
    ) {
      query = query.eq("city", cityParam as ScrapCity);
    }

    const { data, error } = await query;
    if (error) {
      console.error("[GET /api/scraps] Supabase error:", error);
      throw new Error(error.message);
    }

    return NextResponse.json({ scraps: (data ?? []) as ScrappedLink[] });
  } catch (error) {
    console.error("[GET /api/scraps] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "스크랩 목록을 불러오지 못했습니다." },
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

  const parsed = createScrapSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message;
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: firstIssue ?? "입력 값을 확인해 주세요.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("scrapped_links")
      .insert(parsed.data)
      .select("*")
      .single<ScrappedLink>();

    if (error || !data) {
      throw new Error(error?.message ?? "Failed to create scrap");
    }

    return NextResponse.json({ scrap: data }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/scraps] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "스크랩 저장에 실패했습니다." },
      { status: 500 }
    );
  }
}
