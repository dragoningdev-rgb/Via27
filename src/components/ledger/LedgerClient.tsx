"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  PiggyBank,
  Plus,
  Receipt,
  Trash2,
  Wallet,
} from "lucide-react";

import { ExpenseDrawerModal } from "@/components/ledger/ExpenseDrawerModal";
import { formatKrw, formatShortMonthDay } from "@/lib/format";
import type {
  ExpenseCategory,
  ExpenseCity,
  ExpensePaymentMethod,
  ExpenseSummary,
  TripExpense,
} from "@/types/database";

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  food: "식비·카페",
  transport: "교통",
  stay_balance: "숙소 잔금",
  activity: "투어·입장권",
  shopping: "쇼핑",
  misc: "기타",
};

const PAYMENT_LABELS: Record<ExpensePaymentMethod, string> = {
  travel_wallet: "트래블월렛",
  sol_travel: "쏠트래블",
  card: "신용카드",
  cash: "현금",
};

function formatForeignAmount(currency: TripExpense["currency"], amount: number): string {
  if (currency === "EUR") return `€${amount.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}`;
  if (currency === "CHF") return `${amount.toLocaleString("ko-KR", { maximumFractionDigits: 2 })} CHF`;
  return formatKrw(amount);
}

export function LedgerClient() {
  const searchParams = useSearchParams();
  const [expenses, setExpenses] = useState<TripExpense[]>([]);
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deletingIds, setDeletingIds] = useState<Record<string, boolean>>({});
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (searchParams.get("add") === "1") {
      setDrawerOpen(true);
    }
  }, [searchParams]);

  const loadExpenses = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/expenses", { cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as {
        expenses?: TripExpense[];
        summary?: ExpenseSummary;
        message?: string;
      };
      if (!res.ok || !data.expenses || !data.summary) {
        setLoadError(data.message ?? "지출 내역을 불러오지 못했습니다.");
        return;
      }
      setExpenses(data.expenses);
      setSummary(data.summary);
    } catch {
      setLoadError("네트워크 오류로 지출 내역을 불러오지 못했습니다.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadExpenses();
  }, [loadExpenses]);

  async function handleDelete(id: string) {
    setDeletingIds((prev) => ({ ...prev, [id]: true }));
    try {
      const res = await fetch(`/api/expenses/${id}`, { method: "DELETE" });
      if (res.ok) {
        await loadExpenses();
      }
    } finally {
      setDeletingIds((prev) => ({ ...prev, [id]: false }));
    }
  }

  const categoryEntries = summary
    ? (Object.entries(summary.by_category_krw) as [ExpenseCategory, number][])
        .filter(([, val]) => val > 0)
        .sort((a, b) => b[1] - a[1])
    : [];

  const cityEntries = summary
    ? (Object.entries(summary.by_city_krw) as [ExpenseCity, number][])
        .filter(([, val]) => val > 0)
        .sort((a, b) => b[1] - a[1])
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-ink-muted">
            EUR · CHF · KRW 3초 지출 기록 &amp; 귀국 결산 리포트
          </p>
          <h1 className="text-xl font-bold text-ink-primary mt-0.5">
            현지 지출 가계부
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="h-10 px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 self-start sm:self-auto shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>3초 지출 기록</span>
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-4 animate-pulse">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 h-40 rounded-2xl bg-surface border border-border" />
            <div className="h-40 rounded-2xl bg-surface border border-border" />
          </div>
          <div className="h-56 rounded-2xl bg-surface border border-border" />
        </div>
      ) : loadError || !summary ? (
        <div
          role="alert"
          className="rounded-2xl bg-rise-bg border border-rise-border p-5 flex items-start justify-between gap-4"
        >
          <div className="flex items-start gap-2.5 text-sm text-rise-text">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">가계부 데이터를 불러오지 못했습니다</p>
              <p className="text-xs mt-1">{loadError ?? "알 수 없는 오류"}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadExpenses()}
            className="h-9 px-3.5 rounded-xl bg-surface border border-rise-border text-xs font-semibold text-rise-text cursor-pointer"
          >
            다시 시도
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Top Summary Bento */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Total Spent & Wallet Breakdown */}
            <section className="lg:col-span-2 rounded-2xl bg-surface border border-border p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-ink-muted">
                    누적 총 지출 (원화 환산)
                  </p>
                  <p className="mt-1 text-2xl md:text-3xl font-bold tracking-tight text-ink-primary num">
                    {formatKrw(summary.total_krw)}
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-brand-soft border border-atl-border flex items-center justify-center text-brand shrink-0">
                  <Wallet className="w-5 h-5" aria-hidden="true" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 rounded-xl bg-surface-subtle border border-border/70 p-3 num">
                <div>
                  <p className="text-[11px] text-ink-muted">유로 (EUR)</p>
                  <p className="text-sm font-bold text-ink-primary mt-0.5">
                    €{summary.by_currency.EUR.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-muted">스위스 프랑 (CHF)</p>
                  <p className="text-sm font-bold text-ink-primary mt-0.5">
                    {summary.by_currency.CHF.toLocaleString("ko-KR", { maximumFractionDigits: 2 })} CHF
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-muted">원화 (KRW)</p>
                  <p className="text-sm font-bold text-ink-primary mt-0.5">
                    {formatKrw(summary.by_currency.KRW)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary num">
                <span>공용 💑 {formatKrw(summary.by_payer_krw.공용)}</span>
                <span className="text-border-strong">·</span>
                <span>용중 👦 {formatKrw(summary.by_payer_krw.용중)}</span>
                <span className="text-border-strong">·</span>
                <span>아리 👧 {formatKrw(summary.by_payer_krw.아리)}</span>
              </div>
            </section>

            {/* Saved Money Widget */}
            <section className="rounded-2xl bg-drop-bg border border-drop-border p-5 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-drop-text">
                    세이브 머니 (Via27 절약액)
                  </p>
                  <p className="mt-1 text-2xl font-bold text-drop-text num">
                    {formatKrw(summary.saved_money_krw)}
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-surface border border-drop-border flex items-center justify-center text-drop-text shrink-0">
                  <PiggyBank className="w-5 h-5" aria-hidden="true" />
                </div>
              </div>

              <p className="text-xs text-emerald-900/80 leading-relaxed">
                항공권·숙소 예약가 대비 가격 하락 시그널로 재예약 시 아낄 수 있는 누적 금액입니다.
              </p>
            </section>
          </div>

          {/* Category & City Breakdown Bars */}
          {(categoryEntries.length > 0 || cityEntries.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <section className="rounded-2xl bg-surface border border-border p-5 space-y-3">
                <h2 className="text-sm font-semibold text-ink-primary">
                  카테고리별 지출
                </h2>
                <div className="space-y-2.5">
                  {categoryEntries.map(([cat, amount]) => {
                    const pct =
                      summary.total_krw > 0
                        ? Math.round((amount / summary.total_krw) * 100)
                        : 0;
                    return (
                      <div key={cat} className="space-y-1">
                        <div className="flex items-center justify-between text-xs num">
                          <span className="font-medium text-ink-secondary">
                            {CATEGORY_LABELS[cat]}
                          </span>
                          <span className="font-semibold text-ink-primary">
                            {formatKrw(amount)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-surface-subtle overflow-hidden">
                          <div
                            className="h-full rounded-full bg-brand"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-2xl bg-surface border border-border p-5 space-y-3">
                <h2 className="text-sm font-semibold text-ink-primary">
                  도시별 지출
                </h2>
                <div className="space-y-2.5">
                  {cityEntries.map(([c, amount]) => {
                    const pct =
                      summary.total_krw > 0
                        ? Math.round((amount / summary.total_krw) * 100)
                        : 0;
                    return (
                      <div key={c} className="space-y-1">
                        <div className="flex items-center justify-between text-xs num">
                          <span className="font-medium text-ink-secondary">
                            {c}
                          </span>
                          <span className="font-semibold text-ink-primary">
                            {formatKrw(amount)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-surface-subtle overflow-hidden">
                          <div
                            className="h-full rounded-full bg-quota-ok"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* Expense History List */}
          <section className="rounded-2xl bg-surface border border-border p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink-primary num">
                지출 내역 ({expenses.length}건)
              </h2>
            </div>

            {expenses.length === 0 ? (
              <div className="rounded-xl bg-surface-subtle border border-border/70 p-8 text-center space-y-2">
                <Receipt
                  className="w-8 h-8 text-ink-muted mx-auto"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-ink-primary">
                  아직 기록된 지출이 없습니다
                </p>
                <p className="text-xs text-ink-secondary">
                  우측 상단 &apos;3초 지출 기록&apos;을 눌러 현지 결제 내역을 빠르게 기록해 보세요.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/70 border border-border/70 rounded-xl overflow-hidden">
                {expenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="p-3.5 bg-surface hover:bg-surface-subtle/50 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-brand-soft text-brand">
                          {exp.city}
                        </span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-surface-subtle text-ink-secondary">
                          {CATEGORY_LABELS[exp.category]}
                        </span>
                        <span className="text-[11px] text-ink-muted">
                          {exp.paid_by} · {PAYMENT_LABELS[exp.payment_method]}
                        </span>
                      </div>

                      <p className="text-sm font-semibold text-ink-primary truncate">
                        {exp.memo ?? CATEGORY_LABELS[exp.category]}
                      </p>
                      <p className="text-[11px] text-ink-muted num">
                        {formatShortMonthDay(exp.receipt_date)}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right num">
                        <p className="text-sm font-bold text-ink-primary">
                          {formatKrw(exp.amount_krw)}
                        </p>
                        {exp.currency !== "KRW" && (
                          <p className="text-[11px] text-ink-muted">
                            {formatForeignAmount(exp.currency, exp.amount)}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(deletingIds[exp.id])}
                        onClick={() => void handleDelete(exp.id)}
                        aria-label="지출 삭제"
                        className="w-8 h-8 rounded-lg border border-border bg-surface hover:bg-rise-bg hover:text-rise-text hover:border-rise-border text-ink-muted flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <ExpenseDrawerModal
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onCreated={() => {
          void loadExpenses();
        }}
      />
    </div>
  );
}
