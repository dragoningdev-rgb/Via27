"use client";

import { useEffect, useState } from "react";
import { RefreshCw, Loader2, Clock } from "lucide-react";

const COOLDOWN_SECONDS = 600; // 10 minutes

interface RefreshButtonProps {
  lastCheckedAt: string | null;
  cooldownUntilMs?: number | null;
  isLoading: boolean;
  disabled?: boolean;
  onRefresh: () => void;
  label?: string;
  className?: string;
}

function computeRemainingSeconds(
  lastCheckedAt: string | null,
  cooldownUntilMs: number | null | undefined,
  nowMs: number
): number {
  let remaining = 0;

  if (lastCheckedAt) {
    const checkedMs = Date.parse(lastCheckedAt);
    if (!Number.isNaN(checkedMs)) {
      const elapsed = Math.floor((nowMs - checkedMs) / 1000);
      remaining = Math.max(remaining, COOLDOWN_SECONDS - elapsed);
    }
  }

  if (cooldownUntilMs && cooldownUntilMs > nowMs) {
    remaining = Math.max(remaining, Math.ceil((cooldownUntilMs - nowMs) / 1000));
  }

  return remaining > 0 ? remaining : 0;
}

function formatCountdown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function RefreshButton({
  lastCheckedAt,
  cooldownUntilMs = null,
  isLoading,
  disabled = false,
  onRefresh,
  label = "지금 조회",
  className = "",
}: RefreshButtonProps) {
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    computeRemainingSeconds(lastCheckedAt, cooldownUntilMs, Date.now())
  );

  useEffect(() => {
    const initial = computeRemainingSeconds(
      lastCheckedAt,
      cooldownUntilMs,
      Date.now()
    );
    setRemainingSeconds(initial);

    if (initial <= 0) return;

    const timer = window.setInterval(() => {
      const next = computeRemainingSeconds(
        lastCheckedAt,
        cooldownUntilMs,
        Date.now()
      );
      setRemainingSeconds(next);
      if (next <= 0) {
        window.clearInterval(timer);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [lastCheckedAt, cooldownUntilMs]);

  const inCooldown = remainingSeconds > 0;
  const isDisabled = disabled || isLoading || inCooldown;

  return (
    <button
      type="button"
      onClick={onRefresh}
      disabled={isDisabled}
      title={
        inCooldown
          ? `10분 쿨다운 적용 중 (${formatCountdown(remainingSeconds)} 남음)`
          : "SerpApi 실시간 가격 조회 (1회 차감)"
      }
      className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed ${
        inCooldown
          ? "bg-surface-subtle text-ink-muted border border-border"
          : "bg-brand hover:bg-brand-hover text-white disabled:opacity-60"
      } ${className}`.trim()}
    >
      {isLoading ? (
        <>
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          <span>조회 중...</span>
        </>
      ) : inCooldown ? (
        <>
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="num">{formatCountdown(remainingSeconds)}</span>
        </>
      ) : (
        <>
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
