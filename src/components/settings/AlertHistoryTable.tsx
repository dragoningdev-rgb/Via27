"use client";

import { useMemo, useState } from "react";
import { Building2, CheckCircle2, Plane, XCircle } from "lucide-react";

import { PriceDeltaBadge } from "@/components/ui/PriceDeltaBadge";
import { formatKrw, formatKstDateTime } from "@/lib/format";
import type { AlertLog, AlertReason } from "@/types/database";

interface AlertHistoryTableProps {
  alerts: AlertLog[];
}

type FilterType = "all" | "flight" | "hotel";

const REASON_LABELS: Record<AlertReason, { label: string; style: string }> = {
  availability_reopened: {
    label: "객실 오픈",
    style: "bg-brand-soft text-brand border border-atl-border",
  },
  target_hit: {
    label: "목표가 도달",
    style: "bg-target-bg text-target-text",
  },
  all_time_low: {
    label: "최저가 갱신",
    style: "bg-atl-bg text-atl-text border border-atl-border",
  },
  price_drop: {
    label: "가격 하락",
    style: "bg-drop-bg text-drop-text border border-drop-border",
  },
};

export function AlertHistoryTable({ alerts }: AlertHistoryTableProps) {
  const [filter, setFilter] = useState<FilterType>("all");

  const filtered = useMemo(() => {
    if (filter === "all") return alerts;
    return alerts.filter((a) => a.tracker_type === filter);
  }, [alerts, filter]);

  return (
    <section className="rounded-2xl bg-surface border border-border p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary">
            알림 발송 이력
          </h2>
          <p className="text-xs text-ink-muted mt-0.5 num">
            최근 {filtered.length}건
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              { value: "all", label: "전체" },
              { value: "flight", label: "항공권" },
              { value: "hotel", label: "호텔" },
            ] as { value: FilterType; label: string }[]
          ).map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setFilter(tab.value)}
              className={`h-8 px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                filter === tab.value
                  ? "bg-brand text-white"
                  : "bg-surface-subtle text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl bg-surface-subtle border border-border/70 p-6 text-center text-xs text-ink-muted">
          아직 발송된 알림 이력이 없습니다. 가격이 하락하거나 목표가에 도달하면 이곳에 기록됩니다.
        </div>
      ) : (
        <div className="divide-y divide-border/70 border border-border/70 rounded-xl overflow-hidden">
          {filtered.map((alert) => {
            const reasonMeta = REASON_LABELS[alert.alert_reason];
            return (
              <div
                key={alert.id}
                className="p-3.5 bg-surface hover:bg-surface-subtle/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-surface-subtle border border-border flex items-center justify-center text-ink-secondary shrink-0 mt-0.5">
                    {alert.tracker_type === "flight" ? (
                      <Plane className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Building2 className="w-4 h-4" aria-hidden="true" />
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${reasonMeta.style}`}
                      >
                        {reasonMeta.label}
                      </span>
                      <span className="text-sm font-semibold text-ink-primary truncate">
                        {alert.tracker_name}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary num">
                      {alert.previous_price_krw !== null && (
                        <span className="line-through text-ink-muted">
                          {formatKrw(alert.previous_price_krw)}
                        </span>
                      )}
                      <span className="font-bold text-ink-primary">
                        {formatKrw(alert.new_price_krw)}
                      </span>
                      {alert.delta_krw !== null && (
                        <PriceDeltaBadge deltaKrw={alert.delta_krw} />
                      )}
                      {alert.ota_name && (
                        <span className="text-ink-muted">· {alert.ota_name}</span>
                      )}
                    </div>

                    {alert.telegram_error && (
                      <p className="text-[11px] text-rise-text">
                        오류: {alert.telegram_error}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0 text-xs">
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      alert.telegram_sent ? "text-drop-text" : "text-rise-text"
                    }`}
                  >
                    {alert.telegram_sent ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>발송 완료</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>발송 실패</span>
                      </>
                    )}
                  </span>
                  <span className="text-[11px] text-ink-muted num">
                    {formatKstDateTime(alert.created_at)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
