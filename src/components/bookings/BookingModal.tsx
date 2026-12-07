"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, Loader2, Trash2 } from "lucide-react";

import { ResponsiveModal } from "@/components/ui/ResponsiveModal";
import type {
  BookingCategory,
  BookingMilestone,
  BookingStatus,
} from "@/types/database";

interface BookingModalProps {
  open: boolean;
  editing: BookingMilestone | null;
  onClose: () => void;
  onSaved: (booking: BookingMilestone, isNew: boolean) => void;
  onDeleted: (id: string) => void;
}

const CATEGORIES: { value: BookingCategory; label: string }[] = [
  { value: "train", label: "🚄 기차" },
  { value: "ferry", label: "⛴️ 페리" },
  { value: "activity", label: "🎟️ 티켓/투어" },
  { value: "flight", label: "✈️ 항공" },
  { value: "other", label: "📌 기타" },
];

function isoToKstLocalInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "2027-02-01T09:00";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export function BookingModal({
  open,
  editing,
  onClose,
  onSaved,
  onDeleted,
}: BookingModalProps) {
  const [category, setCategory] = useState<BookingCategory>("train");
  const [title, setTitle] = useState("");
  const [routeOrLocation, setRouteOrLocation] = useState("");
  const [openDateLocal, setOpenDateLocal] = useState("2027-02-01T09:00");
  const [bookingUrl, setBookingUrl] = useState("");
  const [planBNotes, setPlanBNotes] = useState("");
  const [status, setStatus] = useState<BookingStatus>("waiting");

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setCategory(editing.category);
      setTitle(editing.title);
      setRouteOrLocation(editing.route_or_location ?? "");
      setOpenDateLocal(isoToKstLocalInput(editing.open_date));
      setBookingUrl(editing.booking_url ?? "");
      setPlanBNotes(editing.plan_b_notes ?? "");
      setStatus(editing.status);
    } else {
      setCategory("train");
      setTitle("");
      setRouteOrLocation("");
      setOpenDateLocal("2027-02-01T09:00");
      setBookingUrl("");
      setPlanBNotes("");
      setStatus("waiting");
    }
    setConfirmDelete(false);
    setErrorMessage(null);
  }, [open, editing]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || isDeleting) return;

    if (!title.trim()) {
      setErrorMessage("예매 항목 이름을 입력해 주세요.");
      return;
    }

    const openDateIso = `${openDateLocal}:00+09:00`;
    if (Number.isNaN(Date.parse(openDateIso))) {
      setErrorMessage("오픈 일시 형식이 올바르지 않습니다.");
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    try {
      const endpoint = editing ? `/api/bookings/${editing.id}` : "/api/bookings";
      const method = editing ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          title: title.trim(),
          route_or_location: routeOrLocation.trim() || null,
          open_date: openDateIso,
          booking_url: bookingUrl.trim() || null,
          plan_b_notes: planBNotes.trim() || null,
          status,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        booking?: BookingMilestone;
        message?: string;
      };

      if (!response.ok || !data.booking) {
        setErrorMessage(data.message ?? "예매 일정 저장에 실패했습니다.");
        return;
      }

      onSaved(data.booking, !editing);
      onClose();
    } catch {
      setErrorMessage("네트워크 오류가 발생했습니다.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!editing || isSaving || isDeleting) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    setIsDeleting(true);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/bookings/${editing.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        setErrorMessage("삭제에 실패했습니다.");
        return;
      }
      onDeleted(editing.id);
      onClose();
    } catch {
      setErrorMessage("네트워크 오류가 발생했습니다.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={editing ? "예매 일정 편집" : "예매 일정 추가"}
      description="오픈일 D-3 및 당일에 텔레그램으로 자동 알림이 발송됩니다."
      footer={
        <div className="flex items-center justify-between gap-2">
          <div>
            {editing && (
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={isSaving || isDeleting}
                className={`h-10 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                  confirmDelete
                    ? "bg-rise-text text-white"
                    : "border border-rise-border bg-rise-bg text-rise-text hover:bg-red-100"
                }`}
              >
                {isDeleting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{confirmDelete ? "정말 삭제" : "삭제"}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving || isDeleting}
              className="h-10 px-4 rounded-xl border border-border bg-surface hover:bg-surface-subtle text-sm font-medium text-ink-secondary cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              form="booking-milestone-form"
              disabled={isSaving || isDeleting}
              className="h-10 px-5 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>저장 중...</span>
                </>
              ) : (
                <span>저장</span>
              )}
            </button>
          </div>
        </div>
      }
    >
      <form
        id="booking-milestone-form"
        onSubmit={handleSubmit}
        className="space-y-4"
        noValidate
      >
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-rise-bg border border-rise-border px-3.5 py-2.5 text-xs font-medium text-rise-text"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="booking-category"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              카테고리
            </label>
            <select
              id="booking-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as BookingCategory)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="booking-open-date"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              오픈 일시 (KST)
            </label>
            <input
              id="booking-open-date"
              type="datetime-local"
              value={openDateLocal}
              onChange={(e) => setOpenDateLocal(e.target.value)}
              className="w-full h-11 md:h-10 px-2.5 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary num focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="booking-title"
            className="block text-xs font-semibold text-ink-secondary mb-1.5"
          >
            예매 항목명
          </label>
          <input
            id="booking-title"
            type="text"
            maxLength={180}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="예: 로마 → 살레르노 트랜이탈리아 고속열차"
            className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
          />
        </div>

        <div>
          <label
            htmlFor="booking-route"
            className="block text-xs font-semibold text-ink-secondary mb-1.5"
          >
            구간 / 장소 (선택)
          </label>
          <input
            id="booking-route"
            type="text"
            maxLength={180}
            value={routeOrLocation}
            onChange={(e) => setRouteOrLocation(e.target.value)}
            placeholder="예: Roma Termini → Salerno"
            className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
          />
        </div>

        <div>
          <label
            htmlFor="booking-url"
            className="block text-xs font-semibold text-ink-secondary mb-1.5"
          >
            예매처 URL (선택)
          </label>
          <input
            id="booking-url"
            type="url"
            value={bookingUrl}
            onChange={(e) => setBookingUrl(e.target.value)}
            placeholder="https://www.trenitalia.com/en.html"
            className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
          />
        </div>

        {editing && (
          <div>
            <label
              htmlFor="booking-status"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              상태
            </label>
            <select
              id="booking-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as BookingStatus)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            >
              <option value="waiting">오픈 대기</option>
              <option value="open_today">오늘 오픈</option>
              <option value="completed">예매 완료</option>
              <option value="canceled">취소/보류</option>
            </select>
          </div>
        )}

        <div>
          <label
            htmlFor="booking-planb"
            className="block text-xs font-semibold text-ink-secondary mb-1.5"
          >
            플랜 B 메모 (대체 루트/매진 대비)
          </label>
          <textarea
            id="booking-planb"
            rows={3}
            maxLength={600}
            value={planBNotes}
            onChange={(e) => setPlanBNotes(e.target.value)}
            placeholder="예: 날씨 악화 페리 결항 시 SITA 버스 대체 루트"
            className="w-full px-3 py-2.5 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand resize-none"
          />
        </div>
      </form>
    </ResponsiveModal>
  );
}
