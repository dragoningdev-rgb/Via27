import type { QuotaHealthStatus } from "@/types/database";

interface QuotaPillProps {
  used?: number;
  limit?: number;
  variant?: "compact" | "detailed";
}

function getQuotaStatus(used: number, limit: number): QuotaHealthStatus {
  if (limit <= 0) return "danger";
  const ratio = used / limit;
  if (ratio >= 0.9) return "danger";
  if (ratio >= 0.7) return "warn";
  return "ok";
}

const STATUS_STYLES: Record<
  QuotaHealthStatus,
  { dot: string; text: string; bg: string; border: string }
> = {
  ok: {
    dot: "bg-quota-ok",
    text: "text-quota-ok",
    bg: "bg-drop-bg",
    border: "border-drop-border",
  },
  warn: {
    dot: "bg-quota-warn",
    text: "text-quota-warn",
    bg: "bg-amber-50",
    border: "border-amber-200",
  },
  danger: {
    dot: "bg-quota-danger",
    text: "text-quota-danger",
    bg: "bg-rise-bg",
    border: "border-rise-border",
  },
};

export function QuotaPill({
  used = 0,
  limit = 250,
  variant = "compact",
}: QuotaPillProps) {
  const status = getQuotaStatus(used, limit);
  const styles = STATUS_STYLES[status];

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold num ${styles.bg} ${styles.border} ${styles.text}`}
      title={`이번 달 SerpApi 사용량: ${used} / ${limit}회`}
      aria-label={`이번 달 API 사용량 ${used}회 / ${limit}회`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full shrink-0 ${styles.dot}`}
        aria-hidden="true"
      />
      {variant === "detailed" ? (
        <span className="whitespace-nowrap">
          이번 달 API {used}/{limit}회
        </span>
      ) : (
        <span className="whitespace-nowrap">
          API {used}/{limit}
        </span>
      )}
    </div>
  );
}
