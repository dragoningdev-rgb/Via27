"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, CalendarCheck2, Plus } from "lucide-react";

import { BookingCard } from "@/components/bookings/BookingCard";
import { BookingModal } from "@/components/bookings/BookingModal";
import type { BookingMilestone, BookingStatus } from "@/types/database";

export function BookingsClient() {
  const [bookings, setBookings] = useState<BookingMilestone[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [updatingIds, setUpdatingIds] = useState<Record<string, boolean>>({});
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BookingMilestone | null>(null);

  const loadBookings = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/bookings", { cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as {
        bookings?: BookingMilestone[];
        message?: string;
      };
      if (!res.ok || !data.bookings) {
        setLoadError(data.message ?? "예매 캘린더를 불러오지 못했습니다.");
        return;
      }
      setBookings(data.bookings);
    } catch {
      setLoadError("네트워크 오류로 예매 캘린더를 불러오지 못했습니다.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const upcoming = useMemo(
    () =>
      bookings.filter(
        (b) => b.status === "waiting" || b.status === "open_today"
      ),
    [bookings]
  );

  const completed = useMemo(
    () =>
      bookings.filter(
        (b) => b.status === "completed" || b.status === "canceled"
      ),
    [bookings]
  );

  async function handleStatusChange(id: string, status: BookingStatus) {
    setUpdatingIds((prev) => ({ ...prev, [id]: true }));
    try {
      const res = await fetch(`/api/bookings/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        booking?: BookingMilestone;
      };
      if (res.ok && data.booking) {
        const updated = data.booking;
        setBookings((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
      }
    } finally {
      setUpdatingIds((prev) => ({ ...prev, [id]: false }));
    }
  }

  function handleSaved(booking: BookingMilestone, isNew: boolean) {
    setBookings((prev) => {
      const next = isNew
        ? [...prev, booking]
        : prev.map((item) => (item.id === booking.id ? booking : item));
      return next.sort(
        (a, b) => Date.parse(a.open_date) - Date.parse(b.open_date)
      );
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-ink-muted">
            기차 · 페리 · 미술관 오픈일 D-3 &amp; 당일 텔레그램 자동 알림
          </p>
          <h1 className="text-xl font-bold text-ink-primary mt-0.5">
            예매 오픈 캘린더
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          className="h-10 px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 self-start sm:self-auto shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>예매 일정 추가</span>
        </button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-44 rounded-2xl bg-surface border border-border"
            />
          ))}
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-2xl bg-rise-bg border border-rise-border p-5 flex items-start justify-between gap-4"
        >
          <div className="flex items-start gap-2.5 text-sm text-rise-text">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">예매 캘린더를 불러오지 못했습니다</p>
              <p className="text-xs mt-1">{loadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadBookings()}
            className="h-9 px-3.5 rounded-xl bg-surface border border-rise-border text-xs font-semibold text-rise-text cursor-pointer"
          >
            다시 시도
          </button>
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-border p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-brand-soft border border-atl-border flex items-center justify-center text-brand mx-auto">
            <CalendarCheck2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-ink-primary">
            등록된 예매 일정이 없습니다
          </p>
          <p className="text-xs text-ink-secondary">
            Supabase에서 003_planning_hub.sql을 실행하면 주요 유럽 열차·페리·투어 오픈 일정이 자동 등록됩니다.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Upcoming */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-secondary num">
              다가오는 예매 ({upcoming.length})
            </h2>
            {upcoming.length === 0 ? (
              <div className="rounded-xl bg-surface border border-border p-5 text-xs text-ink-muted">
                대기 중인 예매가 모두 완료되었습니다!
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {upcoming.map((b) => (
                  <BookingCard
                    key={b.id}
                    booking={b}
                    isUpdating={Boolean(updatingIds[b.id])}
                    onStatusChange={(id, status) =>
                      void handleStatusChange(id, status)
                    }
                    onEdit={(target) => {
                      setEditing(target);
                      setModalOpen(true);
                    }}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Completed */}
          {completed.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-muted num">
                완료된 예매 ({completed.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {completed.map((b) => (
                  <BookingCard
                    key={b.id}
                    booking={b}
                    isUpdating={Boolean(updatingIds[b.id])}
                    onStatusChange={(id, status) =>
                      void handleStatusChange(id, status)
                    }
                    onEdit={(target) => {
                      setEditing(target);
                      setModalOpen(true);
                    }}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      <BookingModal
        open={modalOpen}
        editing={editing}
        onClose={() => setModalOpen(false)}
        onSaved={handleSaved}
        onDeleted={(id) =>
          setBookings((prev) => prev.filter((item) => item.id !== id))
        }
      />
    </div>
  );
}
