"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Lock, Plane, AlertCircle, Loader2 } from "lucide-react";

interface LoginErrorResponse {
  error?: string;
  message?: string;
}

export default function LoginPage() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submitPin(targetPin: string) {
    if (targetPin.length !== 4 || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: targetPin }),
      });

      if (response.ok) {
        router.replace("/");
        router.refresh();
        return;
      }

      const data = (await response.json().catch(() => ({}))) as LoginErrorResponse;
      setErrorMessage(
        data.message ?? "PIN 번호가 일치하지 않습니다. 다시 시도해 주세요."
      );
      setPin("");
    } catch {
      setErrorMessage("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handlePinChange(rawValue: string) {
    const digitsOnly = rawValue.replace(/\D/g, "").slice(0, 4);
    setPin(digitsOnly);
    if (errorMessage) {
      setErrorMessage(null);
    }
    if (digitsOnly.length === 4) {
      void submitPin(digitsOnly);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pin.length !== 4) {
      setErrorMessage("4자리 숫자 PIN을 입력해 주세요.");
      return;
    }
    void submitPin(pin);
  }

  return (
    <main className="min-h-dvh bg-canvas flex flex-col items-center justify-center px-4 py-10 pt-safe pb-safe">
      <div className="w-full max-w-[380px] rounded-2xl bg-surface border border-border shadow-sm p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-7">
          <div className="w-12 h-12 rounded-2xl bg-brand-soft border border-atl-border flex items-center justify-center text-brand mb-4">
            <Plane className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="flex items-baseline gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
              Via27
            </h1>
            <span className="text-xs font-medium text-ink-muted">
              2027 Europe
            </span>
          </div>
          <p className="mt-2 text-sm text-ink-secondary">
            4자리 PIN 번호를 입력해 주세요
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div>
            <label htmlFor="via27-pin" className="sr-only">
              4자리 PIN 번호
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="via27-pin"
                name="pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="one-time-code"
                autoFocus
                maxLength={4}
                disabled={isSubmitting}
                value={pin}
                onChange={(e) => handlePinChange(e.target.value)}
                placeholder="••••"
                aria-invalid={errorMessage !== null}
                className="w-full h-12 pl-10 pr-4 rounded-xl border border-border-strong bg-surface text-ink-primary text-center text-xl font-semibold tracking-[0.5em] num placeholder:tracking-[0.35em] placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand transition-colors disabled:opacity-60"
              />
            </div>
            <div className="mt-3 flex items-center justify-center gap-2.5" aria-hidden="true">
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  className={`h-2 w-2 rounded-full transition-colors ${
                    idx < pin.length ? "bg-brand" : "bg-border-strong"
                  }`}
                />
              ))}
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-rise-bg border border-rise-border px-3.5 py-2.5 text-xs font-medium text-rise-text"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || pin.length !== 4}
            className="w-full h-12 rounded-xl bg-brand hover:bg-brand-hover text-white text-base font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>확인 중...</span>
              </>
            ) : (
              <span>잠금 해제</span>
            )}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-ink-muted">
          2027.05.23 – 06.13 · 이탈리아 · 스위스 · 프랑스
        </p>
      </div>
    </main>
  );
}
