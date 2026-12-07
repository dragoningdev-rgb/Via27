import { formatKrwDelta } from "@/lib/format";

export type SemanticBadgeKind =
  | "all_time_low"
  | "target_hit"
  | "sold_out"
  | "fallback";

interface PriceDeltaBadgeProps {
  deltaKrw?: number | null;
  statusBadge?: SemanticBadgeKind;
  className?: string;
}

const STATUS_BADGE_CONFIG: Record<
  SemanticBadgeKind,
  { label: string; style: string }
> = {
  all_time_low: {
    label: "최저가 갱신",
    style: "bg-atl-bg text-atl-text border border-atl-border",
  },
  target_hit: {
    label: "목표가 도달",
    style: "bg-target-bg text-target-text",
  },
  sold_out: {
    label: "객실 없음",
    style: "bg-slate-100 text-slate-600 border border-slate-200",
  },
  fallback: {
    label: "동일노선 최저",
    style: "bg-amber-50 text-amber-700 border border-amber-200",
  },
};

const BASE_PILL =
  "text-xs font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap num";

export function PriceDeltaBadge({
  deltaKrw,
  statusBadge,
  className = "",
}: PriceDeltaBadgeProps) {
  if (statusBadge) {
    const config = STATUS_BADGE_CONFIG[statusBadge];
    return (
      <span className={`${BASE_PILL} ${config.style} ${className}`.trim()}>
        {config.label}
      </span>
    );
  }

  if (deltaKrw === null || deltaKrw === undefined) {
    return null;
  }

  if (deltaKrw < 0) {
    return (
      <span
        className={`${BASE_PILL} bg-drop-bg text-drop-text border border-drop-border ${className}`.trim()}
      >
        <span aria-hidden="true">▼</span>
        <span>{formatKrwDelta(deltaKrw)}</span>
      </span>
    );
  }

  if (deltaKrw > 0) {
    return (
      <span
        className={`${BASE_PILL} bg-rise-bg text-rise-text border border-rise-border ${className}`.trim()}
      >
        <span aria-hidden="true">▲</span>
        <span>{formatKrwDelta(deltaKrw)}</span>
      </span>
    );
  }

  return (
    <span
      className={`${BASE_PILL} bg-slate-100 text-slate-500 ${className}`.trim()}
    >
      변동 없음
    </span>
  );
}
