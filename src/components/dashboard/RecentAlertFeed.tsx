import Link from "next/link";
import { ArrowRight, Bell, Building2, Plane } from "lucide-react";

import { formatKrw, formatKrwDelta, formatKstDateTime } from "@/lib/format";
import type { AlertLog, AlertReason } from "@/types/database";

interface RecentAlertFeedProps {
  alerts: AlertLog[];
}

const REASON_BADGE: Record<AlertReason, { label: string; style: string }> = {
  availability_reopened: {
    label: "객실 오픈",
    style: "bg-brand-soft text-brand",
  },
  target_hit: {
    label: "목표가 도달",
    style: "bg-target-bg text-target-text",
  },
  all_time_low: {
    label: "최저가 갱신",
    style: "bg-atl-bg text-atl-text",
  },
  price_drop: {
    label: "가격 하락",
    style: "bg-drop-bg text-drop-text",
  },
};

export function RecentAlertFeed({ alerts }: RecentAlertFeedProps) {
  return (
    <section className="rounded-2xl bg-surface border border-border p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-secondary">
            최근 알림
          </h2>
        </div>

        <Link
          href="/settings"
          className="text-xs font-semibold text-brand hover:text-brand-hover inline-flex items-center gap-1"
        >
          <span>이력</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>

      {alerts.length === 0 ? (
        <div className="rounded-xl bg-surface-subtle border border-border/70 p-5 text-center text-xs text-ink-muted">
          최근 발송된 알림이 없습니다. 가격 하락이나 목표가 도달 시 이곳과 텔레그램에 표시됩니다.
        </div>
      ) : (
        <ul className="space-y-2.5">
          {alerts.map((alert) => {
            const badge = REASON_BADGE[alert.alert_reason];
            return (
              <li
                key={alert.id}
                className="rounded-xl bg-surface-subtle/70 border border-border/70 p-3 flex items-start gap-2.5"
              >
                <span className="w-7 h-7 rounded-lg bg-surface border border-border flex items-center justify-center text-ink-secondary shrink-0 mt-0.5">
                  {alert.tracker_type === "flight" ? (
                    <Plane className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </span>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${badge.style}`}
                    >
                      {badge.label}
                    </span>
                    <span className="text-[10px] text-ink-muted num shrink-0">
                      {formatKstDateTime(alert.created_at)}
                    </span>
                  </div>

                  <p className="text-xs font-semibold text-ink-primary truncate">
                    {alert.tracker_name}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs num">
                    <span className="font-bold text-ink-primary">
                      {formatKrw(alert.new_price_krw)}
                    </span>
                    {alert.delta_krw !== null && alert.delta_krw < 0 && (
                      <span className="text-[11px] font-semibold text-drop-text">
                        (▼ {formatKrwDelta(alert.delta_krw)})
                      </span>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
