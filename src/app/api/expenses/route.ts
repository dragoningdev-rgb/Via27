import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getKstTodayDateString } from "@/lib/format";
import { getSupabaseAdmin } from "@/lib/supabase";
import type {
  ExpenseCategory,
  ExpenseCity,
  ExpenseCurrency,
  ExpenseSummary,
  TripExpense,
} from "@/types/database";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

const DEFAULT_RATES: Record<ExpenseCurrency, number> = {
  EUR: 1500,
  CHF: 1620,
  KRW: 1,
};

const createExpenseSchema = z.object({
  paid_by: z.enum(["공용", "용중", "아리"]),
  currency: z.enum(["EUR", "CHF", "KRW"]),
  amount: z.number().positive("금액은 0보다 커야 합니다."),
  exchange_rate: z.number().positive().optional(),
  payment_method: z.enum(["travel_wallet", "sol_travel", "card", "cash"]),
  category: z.enum([
    "food",
    "transport",
    "stay_balance",
    "activity",
    "shopping",
    "misc",
  ]),
  city: z.enum(["로마", "남부", "나폴리", "스위스", "안시", "파리", "기타"]),
  memo: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v ?? null)),
  receipt_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

interface PriceCompareRow {
  booked_price_krw: number | null;
  latest_price_krw: number | null;
}

function buildExpenseSummary(
  expenses: TripExpense[],
  savedMoneyKrw: number
): ExpenseSummary {
  const byCategory: Record<ExpenseCategory, number> = {
    food: 0,
    transport: 0,
    stay_balance: 0,
    activity: 0,
    shopping: 0,
    misc: 0,
  };
  const byCity: Record<ExpenseCity, number> = {
    로마: 0,
    남부: 0,
    나폴리: 0,
    스위스: 0,
    안시: 0,
    파리: 0,
    기타: 0,
  };
  const byCurrency = { EUR: 0, CHF: 0, KRW: 0 };
  const byPayer = { 공용: 0, 용중: 0, 아리: 0 };
  let totalKrw = 0;

  for (const exp of expenses) {
    const amt = Number(exp.amount) || 0;
    const krw = Number(exp.amount_krw) || 0;
    totalKrw += krw;
    byCurrency[exp.currency] = Number((byCurrency[exp.currency] + amt).toFixed(2));
    byPayer[exp.paid_by] += krw;
    byCategory[exp.category] += krw;
    byCity[exp.city] += krw;
  }

  return {
    total_krw: totalKrw,
    by_currency: byCurrency,
    by_payer_krw: byPayer,
    by_category_krw: byCategory,
    by_city_krw: byCity,
    saved_money_krw: savedMoneyKrw,
  };
}

export async function GET() {
  try {
    const supabase = getSupabaseAdmin();

    const [expensesRes, flightsRes, hotelsRes] = await Promise.all([
      supabase
        .from("trip_expenses")
        .select("*")
        .order("receipt_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("flight_trackers")
        .select("booked_price_krw, latest_price_krw"),
      supabase
        .from("hotel_trackers")
        .select("booked_price_krw, latest_price_krw"),
    ]);

    if (expensesRes.error) {
      console.error("[GET /api/expenses] Supabase error:", expensesRes.error);
      throw new Error(expensesRes.error.message);
    }

    const expenses = (expensesRes.data ?? []).map((row) => ({
      ...(row as TripExpense),
      amount: Number(row.amount),
      exchange_rate: Number(row.exchange_rate),
    }));

    // Calculate total "Saved Money" from flights & hotels where live price dropped below booked price
    let savedMoneyKrw = 0;
    const compareRows = [
      ...((flightsRes.data ?? []) as PriceCompareRow[]),
      ...((hotelsRes.data ?? []) as PriceCompareRow[]),
    ];
    for (const row of compareRows) {
      if (
        row.booked_price_krw !== null &&
        row.latest_price_krw !== null &&
        row.booked_price_krw > row.latest_price_krw
      ) {
        savedMoneyKrw += row.booked_price_krw - row.latest_price_krw;
      }
    }

    const summary = buildExpenseSummary(expenses, savedMoneyKrw);
    return NextResponse.json({ expenses, summary });
  } catch (error) {
    console.error("[GET /api/expenses] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "지출 내역을 불러오지 못했습니다." },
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

  const parsed = createExpenseSchema.safeParse(body);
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

  const { currency, amount, receipt_date, ...rest } = parsed.data;
  const rate =
    currency === "KRW"
      ? 1
      : (parsed.data.exchange_rate ?? DEFAULT_RATES[currency]);
  const amountKrw = Math.round(amount * rate);

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("trip_expenses")
      .insert({
        ...rest,
        currency,
        amount,
        exchange_rate: rate,
        amount_krw: amountKrw,
        receipt_date: receipt_date ?? getKstTodayDateString(),
      })
      .select("*")
      .single<TripExpense>();

    if (error || !data) {
      throw new Error(error?.message ?? "Failed to create expense");
    }

    return NextResponse.json(
      {
        expense: {
          ...data,
          amount: Number(data.amount),
          exchange_rate: Number(data.exchange_rate),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[POST /api/expenses] Error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "지출 기록 저장에 실패했습니다." },
      { status: 500 }
    );
  }
}
