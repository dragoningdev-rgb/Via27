import { Gauge } from "lucide-react";

import type { QuotaStatus } from "@/types/database";

interface QuotaBreakdownCardProps {
  quota: QuotaStatus;
}

const BAR_COLORS: Record<QuotaStatus["status"], string> = {
  ok: "bg-quota-ok",
  warn: "bg-quota-warn",
  danger: "bg-quota-danger",
};

const TEXT_COLORS: Record<QuotaStatus["status"], string> = {
  ok: "text-quota-ok",
  warn: "text-quota-warn",
  danger: "text-quota-danger",
};

export function QuotaBreakdownCard({ quota }: QuotaBreakdownCardProps) {
  const percent =
    quota.limit > 0
      ? Math.min(100, Math.round((quota.used / quota.limit) * 100))
      : 100;
  const cronLimit = Math.max(0, quota.limit - quota.reserve_manual);

  return (
    <section className="rounded-2xl bg-surface border border-border p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-brand-soft border border-atl-border flex items-center justify-center text-brand">
            <Gauge className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-ink-primary">
              월간 SerpApi 쿼터 ({quota.month_kst} KST)
            </h2>
            <p className="text-xs text-ink-muted num">
              자동 상한 {cronLimit}회 · 수동 예약분 {quota.reserve_manual}회
            </p>
          </div>
        </div>

        <span className={`text-lg font-bold num ${TEXT_COLORS[quota.status]}`}>
          {quota.used} / {quota.limit}
        </span>
      </div>

      {/* Progress Bar */}
      <div className="space-y-1.5">
        <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden border border-border/60">
          <div
            className={`h-full rounded-full transition-all ${BAR_COLORS[quota.status]}`}
            style={{ width: `${percent}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] text-ink-muted num">
          <span>사용률 {percent}%</span>
          <span>
            잔여: 전체 {quota.remaining_total}회 (자동 {quota.remaining_cron}회)
          </span>
        </div>
      </div>

      {/* Breakdown by engine & purpose */}
      <div className="grid grid-cols-2 gap-3 pt-1">
        <div className="rounded-xl bg-surface-subtle border border-border/70 p-3 space-y-1.5 text-xs">
          <p className="text-[11px] font-semibold text-ink-muted">엔진별</p>
          <div className="flex items-center justify-between">
            <span className="text-ink-secondary">항공권 (Flights)</span>
            <span className="font-semibold text-ink-primary num">
              {quota.by_engine.google_flights}회
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-ink-secondary">호텔 (Hotels)</span>
            <span className="font-semibold text-ink-primary num">
              {quota.by_engine.google_hotels}회
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-surface-subtle border border-border/70 p-3 space-y-1.5 text-xs">
          <p className="text-[11px] font-semibold text-ink-muted">용도별</p>
          <div className="flex items-center justify-between">
            <span className="text-ink-secondary">자동 크론</span>
            <span className="font-semibold text-ink-primary num">
              {quota.by_purpose.cron}회
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-ink-secondary">수동 조회</span>
            <span className="font-semibold text-ink-primary num">
              {quota.by_purpose.manual}회
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-ink-secondary">숙소 검색</span>
            <span className="font-semibold text-ink-primary num">
              {quota.by_purpose.discovery}회
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
