"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, Loader2 } from "lucide-react";

import { ResponsiveModal } from "@/components/ui/ResponsiveModal";
import { formatKrw, getKstTodayDateString } from "@/lib/format";
import type {
  ExpenseCategory,
  ExpenseCity,
  ExpenseCurrency,
  ExpensePayer,
  ExpensePaymentMethod,
  TripExpense,
} from "@/types/database";

interface ExpenseDrawerModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (expense: TripExpense) => void;
}

const DEFAULT_RATES: Record<ExpenseCurrency, number> = {
  EUR: 1500,
  CHF: 1620,
  KRW: 1,
};

const CURRENCY_TABS: { value: ExpenseCurrency; label: string; symbol: string }[] = [
  { value: "EUR", label: "EUR €", symbol: "€" },
  { value: "CHF", label: "CHF", symbol: "CHF" },
  { value: "KRW", label: "KRW ₩", symbol: "₩" },
];

const PAYERS: { value: ExpensePayer; label: string }[] = [
  { value: "공용", label: "공용 💑" },
  { value: "용중", label: "용중 👦" },
  { value: "아리", label: "아리 👧" },
];

const PAYMENT_METHODS: { value: ExpensePaymentMethod; label: string }[] = [
  { value: "travel_wallet", label: "트래블월렛" },
  { value: "sol_travel", label: "쏠트래블" },
  { value: "card", label: "신용카드" },
  { value: "cash", label: "현금" },
];

const CATEGORIES: { value: ExpenseCategory; label: string }[] = [
  { value: "food", label: "🍽️ 식비·카페" },
  { value: "transport", label: "🚆 교통" },
  { value: "activity", label: "🎟️ 투어·입장권" },
  { value: "shopping", label: "🛍️ 쇼핑" },
  { value: "stay_balance", label: "🏨 숙소 잔금·도시세" },
  { value: "misc", label: "📌 기타" },
];

const CITIES: ExpenseCity[] = [
  "로마",
  "남부",
  "나폴리",
  "스위스",
  "안시",
  "파리",
  "기타",
];

export function ExpenseDrawerModal({
  open,
  onClose,
  onCreated,
}: ExpenseDrawerModalProps) {
  const [currency, setCurrency] = useState<ExpenseCurrency>("EUR");
  const [amountInput, setAmountInput] = useState("");
  const [exchangeRate, setExchangeRate] = useState("1500");
  const [paidBy, setPaidBy] = useState<ExpensePayer>("공용");
  const [paymentMethod, setPaymentMethod] =
    useState<ExpensePaymentMethod>("travel_wallet");
  const [category, setCategory] = useState<ExpenseCategory>("food");
  const [city, setCity] = useState<ExpenseCity>("파리");
  const [memo, setMemo] = useState("");
  const [receiptDate, setReceiptDate] = useState(() => getKstTodayDateString());
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setReceiptDate(getKstTodayDateString());
  }, [open]);

  function handleCurrencyChange(next: ExpenseCurrency) {
    setCurrency(next);
    setExchangeRate(String(DEFAULT_RATES[next]));
  }

  const parsedAmount = Number(amountInput.replace(/,/g, "").trim());
  const parsedRate =
    currency === "KRW" ? 1 : Number(exchangeRate.replace(/,/g, "").trim());
  const previewKrw =
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    Number.isFinite(parsedRate) &&
    parsedRate > 0
      ? Math.round(parsedAmount * parsedRate)
      : 0;

  function resetAndClose() {
    setAmountInput("");
    setMemo("");
    setErrorMessage(null);
    onClose();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage("0보다 큰 금액을 입력해 주세요.");
      return;
    }
    if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
      setErrorMessage("환율을 올바르게 입력해 주세요.");
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paid_by: paidBy,
          currency,
          amount: parsedAmount,
          exchange_rate: parsedRate,
          payment_method: paymentMethod,
          category,
          city,
          memo: memo.trim() || null,
          receipt_date: receiptDate,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        expense?: TripExpense;
        message?: string;
      };

      if (!response.ok || !data.expense) {
        setErrorMessage(data.message ?? "지출 기록 저장에 실패했습니다.");
        return;
      }

      onCreated(data.expense);
      resetAndClose();
    } catch {
      setErrorMessage("네트워크 오류가 발생했습니다.");
    } finally {
      setIsSaving(false);
    }
  }

  const activeCurrencySymbol =
    CURRENCY_TABS.find((t) => t.value === currency)?.symbol ?? "€";

  return (
    <ResponsiveModal
      open={open}
      onClose={resetAndClose}
      title="3초 지출 기록"
      description="통화와 금액만 입력하면 원화 환산액과 결산이 자동 계산됩니다."
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={resetAndClose}
            disabled={isSaving}
            className="h-10 px-4 rounded-xl border border-border bg-surface hover:bg-surface-subtle text-sm font-medium text-ink-secondary cursor-pointer"
          >
            취소
          </button>
          <button
            type="submit"
            form="expense-quick-form"
            disabled={isSaving}
            className="h-10 px-5 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>저장 중...</span>
              </>
            ) : (
              <span>기록 저장</span>
            )}
          </button>
        </div>
      }
    >
      <form
        id="expense-quick-form"
        onSubmit={handleSubmit}
        className="space-y-4"
        noValidate
      >
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-rise-bg border border-rise-border px-3.5 py-2.5 text-xs font-medium text-rise-text"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Currency Tabs */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-surface-subtle p-1 border border-border">
          {CURRENCY_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => handleCurrencyChange(tab.value)}
              className={`h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                currency === tab.value
                  ? "bg-surface text-brand shadow-xs"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Large Amount Input + Live KRW Preview */}
        <div className="rounded-2xl bg-surface-subtle border border-border p-3.5 space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold text-ink-secondary shrink-0">
              {activeCurrencySymbol}
            </span>
            <input
              id="expense-amount"
              type="number"
              inputMode="decimal"
              step="any"
              min={0}
              autoFocus
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder={currency === "KRW" ? "15000" : "24.50"}
              className="w-full bg-transparent text-2xl font-bold text-ink-primary num placeholder:text-ink-muted/60 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between text-xs pt-1 border-t border-border/70">
            <span className="font-semibold text-brand num">
              ≈ {formatKrw(previewKrw)}
            </span>
            {currency !== "KRW" && (
              <label className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                <span>환율</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={exchangeRate}
                  onChange={(e) => setExchangeRate(e.target.value)}
                  className="w-14 text-right font-semibold text-ink-secondary bg-surface rounded px-1 py-0.5 border border-border text-base md:text-[11px] num focus:outline-none"
                />
                <span>원</span>
              </label>
            )}
          </div>
        </div>

        {/* Payer Selector */}
        <div>
          <span className="block text-xs font-semibold text-ink-secondary mb-1.5">
            결제자
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {PAYERS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setPaidBy(p.value)}
                className={`h-9 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  paidBy === p.value
                    ? "bg-brand text-white border-brand"
                    : "bg-surface text-ink-secondary border-border hover:bg-surface-subtle"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Payment Method Chips */}
        <div>
          <span className="block text-xs font-semibold text-ink-secondary mb-1.5">
            결제 수단
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {PAYMENT_METHODS.map((pm) => (
              <button
                key={pm.value}
                type="button"
                onClick={() => setPaymentMethod(pm.value)}
                className={`h-9 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  paymentMethod === pm.value
                    ? "bg-brand-soft text-brand border-atl-border"
                    : "bg-surface text-ink-secondary border-border hover:bg-surface-subtle"
                }`}
              >
                {pm.label}
              </button>
            ))}
          </div>
        </div>

        {/* City & Category */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="expense-city"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              도시
            </label>
            <select
              id="expense-city"
              value={city}
              onChange={(e) => setCity(e.target.value as ExpenseCity)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="expense-category"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              카테고리
            </label>
            <select
              id="expense-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Memo & Date */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="expense-memo"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              메모 (선택)
            </label>
            <input
              id="expense-memo"
              type="text"
              maxLength={300}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="예: 젤라또 2컵, 에스프레소"
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>

          <div>
            <label
              htmlFor="expense-date"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              날짜
            </label>
            <input
              id="expense-date"
              type="date"
              value={receiptDate}
              onChange={(e) => setReceiptDate(e.target.value)}
              className="w-full h-11 md:h-10 px-2.5 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>
        </div>
      </form>
    </ResponsiveModal>
  );
}
