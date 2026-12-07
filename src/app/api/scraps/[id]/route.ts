import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getSupabaseAdmin } from "@/lib/supabase";
import type { ScrappedLink } from "@/types/database";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

const uuidSchema = z.string().uuid();

const patchScrapSchema = z
  .object({
    city: z
      .enum(["전체", "로마", "남부", "나폴리", "스위스", "안시", "파리", "기타"])
      .optional(),
    category: z.enum(["stay", "restaurant", "spot", "shopping", "tip"]).optional(),
    title: z.string().trim().min(1).max(160).optional(),
    url: z.string().trim().url().optional(),
    memo: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v)),
    vote_user_a: z.enum(["want", "hold", "none"]).optional(),
    vote_user_b: z.enum(["want", "hold", "none"]).optional(),
    is_final_confirmed: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "수정할 항목이 필요합니다.",
  });

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "유효하지 않은 스크랩 ID입니다." },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "요청 JSON 형식이 올바르지 않습니다." },
      { status: 400 }
    );
  }

  const parsed = patchScrapSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: "입력 값을 확인해 주세요.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("scrapped_links")
      .update(parsed.data)
      .eq("id", id)
      .select("*")
      .maybeSingle<ScrappedLink>();

    if (error) {
      throw new Error(error.message);
    }
    if (!data) {
      return NextResponse.json(
        { error: "NOT_FOUND", message: "스크랩을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ scrap: data });
  } catch (error) {
    console.error("[PATCH /api/scraps/[id]] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "스크랩 수정에 실패했습니다." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "유효하지 않은 스크랩 ID입니다." },
      { status: 400 }
    );
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("scrapped_links")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle<{ id: string }>();

    if (error) {
      throw new Error(error.message);
    }
    if (!data) {
      return NextResponse.json(
        { error: "NOT_FOUND", message: "스크랩을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("[DELETE /api/scraps/[id]] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "스크랩 삭제에 실패했습니다." },
      { status: 500 }
    );
  }
}
