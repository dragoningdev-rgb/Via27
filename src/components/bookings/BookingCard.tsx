"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Pencil,
  RotateCcw,
  ShieldAlert,
  Ship,
  Ticket,
  TrainFront,
  Plane,
  Pin,
} from "lucide-react";

import { formatDDay, formatKstDateTime, getDDayCount } from "@/lib/format";
import type {
  BookingCategory,
  BookingMilestone,
  BookingStatus,
} from "@/types/database";

interface BookingCardProps {
  booking: BookingMilestone;
  isUpdating: boolean;
  onStatusChange: (id: string, status: BookingStatus) => void;
  onEdit: (booking: BookingMilestone) => void;
}

const CATEGORY_META: Record<
  BookingCategory,
  { label: string; icon: typeof TrainFront }
> = {
  train: { label: "기차", icon: TrainFront },
  ferry: { label: "페리", icon: Ship },
  activity: { label: "티켓·투어", icon: Ticket },
  flight: { label: "항공", icon: Plane },
  other: { label: "기타", icon: Pin },
};

function getKstDatePart(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const y = parts.find((p) => p.type === "year")?.value ?? "2027";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function BookingCard({
  booking,
  isUpdating,
  onStatusChange,
  onEdit,
}: BookingCardProps) {
  const [showPlanB, setShowPlanB] = useState(false);

  const meta = CATEGORY_META[booking.category];
  const Icon = meta.icon;
  const daysRemaining = getDDayCount(getKstDatePart(booking.open_date));
  const isDone = booking.status === "completed" || booking.status === "canceled";
  const isOpenNow =
    !isDone && (booking.status === "open_today" || daysRemaining <= 0);
  const isImminent = !isDone && daysRemaining > 0 && daysRemaining <= 3;

  let badgeLabel: string;
  let badgeClass: string;

  if (booking.status === "completed") {
    badgeLabel = "예매 완료";
    badgeClass = "bg-drop-bg text-drop-text border border-drop-border";
  } else if (booking.status === "canceled") {
    badgeLabel = "취소됨";
    badgeClass = "bg-slate-100 text-slate-500 border border-slate-200";
  } else if (isOpenNow) {
    badgeLabel = "오늘 오픈!";
    badgeClass = "bg-rise-bg text-rise-text border border-rise-border";
  } else if (isImminent) {
    badgeLabel = formatDDay(daysRemaining);
    badgeClass = "bg-amber-50 text-amber-700 border border-amber-200";
  } else {
    badgeLabel = formatDDay(daysRemaining);
    badgeClass = "bg-brand-soft text-brand border border-atl-border";
  }

  return (
    <article
      className={`rounded-2xl bg-surface border p-4 md:p-5 flex flex-col gap-3.5 transition-opacity ${
        isOpenNow
          ? "border-rise-border ring-1 ring-rise-border/50"
          : "border-border"
      } ${isDone ? "opacity-75" : ""}`}
    >
      {/* Top Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-surface-subtle border border-border flex items-center justify-center text-brand shrink-0">
            <Icon className="w-5 h-5" aria-hidden="true" />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`text-xs font-bold px-2.5 py-0.5 rounded-full num ${badgeClass}`}
              >
                {badgeLabel}
              </span>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-surface-subtle text-ink-secondary">
                {meta.label}
              </span>
            </div>

            <h3 className="mt-1.5 text-sm md:text-base font-semibold text-ink-primary leading-snug">
              {booking.title}
            </h3>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-secondary num">
              <span>오픈: {formatKstDateTime(booking.open_date)} KST</span>
              {booking.route_or_location && (
                <>
                  <span className="text-border-strong">·</span>
                  <span className="text-ink-muted">
                    {booking.route_or_location}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onEdit(booking)}
          aria-label={`${booking.title} 편집`}
          className="w-8 h-8 rounded-lg border border-border bg-surface hover:bg-surface-subtle text-ink-secondary hover:text-ink-primary flex items-center justify-center shrink-0 transition-colors cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Collapsible Plan B Note */}
      {booking.plan_b_notes && (
        <div>
          <button
            type="button"
            onClick={() => setShowPlanB((prev) => !prev)}
            className="w-full h-8 px-3 rounded-lg border border-amber-200/80 bg-amber-50/50 hover:bg-amber-50 text-xs font-semibold text-amber-800 flex items-center justify-between transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              <span>플랜 B 메모 확인</span>
            </span>
            {showPlanB ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          {showPlanB && (
            <div className="mt-2 rounded-xl bg-amber-50/70 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 leading-relaxed">
              {booking.plan_b_notes}
            </div>
          )}
        </div>
      )}

      {/* Action Buttons */}
      <div className="mt-auto pt-2.5 border-t border-border/70 flex flex-wrap items-center justify-between gap-2">
        {booking.booking_url ? (
          <a
            href={booking.booking_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors"
          >
            <span>예매처 바로가기</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        ) : (
          <span className="text-xs text-ink-muted">예매 URL 미등록</span>
        )}

        {booking.status === "completed" ? (
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onStatusChange(booking.id, "waiting")}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-border bg-surface hover:bg-surface-subtle text-xs font-semibold text-ink-secondary cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>대기 복구</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onStatusChange(booking.id, "completed")}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-drop-border bg-drop-bg hover:bg-emerald-100 text-xs font-semibold text-drop-text cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>완료 처리</span>
          </button>
        )}
      </div>
    </article>
  );
}
