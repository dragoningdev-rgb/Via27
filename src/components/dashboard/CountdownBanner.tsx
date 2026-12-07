import { CalendarClock, PlaneTakeoff, ShieldCheck } from "lucide-react";

import { formatDDay, getDDayCount } from "@/lib/format";

interface CountdownBannerProps {
  tripName?: string;
  freeCancelDeadline?: string;
  tripStartDate?: string;
}

export function CountdownBanner({
  tripName = "2027 유럽 여행 (이탈리아·스위스·프랑스)",
  freeCancelDeadline = "2027-02-21",
  tripStartDate = "2027-05-23",
}: CountdownBannerProps) {
  const cancelDays = getDDayCount(freeCancelDeadline);
  const tripDays = getDDayCount(tripStartDate);
  const cancelUrgent = cancelDays >= 0 && cancelDays <= 14;

  return (
    <section
      aria-label="여행 및 무료취소 카운트다운"
      className="rounded-2xl bg-surface border border-border p-4 md:p-5"
    >
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-brand-soft border border-atl-border flex items-center justify-center text-brand shrink-0">
            <CalendarClock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted truncate">
              {tripName}
            </p>
            <h2 className="text-sm md:text-base font-bold text-ink-primary mt-0.5">
              대한항공 91일 무료취소 &amp; 출발 카운트다운
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 md:flex md:items-center md:gap-3 shrink-0">
          <div
            className={`rounded-xl border px-3.5 py-2.5 ${
              cancelUrgent
                ? "bg-amber-50 border-amber-200"
                : "bg-surface-subtle border-border/80"
            }`}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
              <ShieldCheck className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
              <span className="truncate">무료취소 마감</span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span
                className={`text-lg font-bold num leading-tight ${
                  cancelUrgent ? "text-amber-700" : "text-brand"
                }`}
              >
                {formatDDay(cancelDays)}
              </span>
              <span className="text-[11px] text-ink-muted num hidden sm:inline">
                {freeCancelDeadline}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-surface-subtle border border-border/80 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
              <PlaneTakeoff className="w-3.5 h-3.5 text-ink-secondary shrink-0" aria-hidden="true" />
              <span className="truncate">유럽 출발</span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span className="text-lg font-bold text-ink-primary num leading-tight">
                {formatDDay(tripDays)}
              </span>
              <span className="text-[11px] text-ink-muted num hidden sm:inline">
                {tripStartDate}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
