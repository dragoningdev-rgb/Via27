"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, Loader2 } from "lucide-react";

import { ResponsiveModal } from "@/components/ui/ResponsiveModal";
import type {
  ScrapCategory,
  ScrapCity,
  ScrappedLink,
} from "@/types/database";

interface ScrapModalProps {
  open: boolean;
  defaultCity?: ScrapCity;
  onClose: () => void;
  onCreated: (scrap: ScrappedLink) => void;
}

const CITIES: ScrapCity[] = [
  "로마",
  "남부",
  "나폴리",
  "스위스",
  "안시",
  "파리",
  "기타",
  "전체",
];

const CATEGORIES: { value: ScrapCategory; label: string }[] = [
  { value: "restaurant", label: "🍽️ 맛집" },
  { value: "spot", label: "📍 스팟/투어" },
  { value: "stay", label: "🏨 숙소" },
  { value: "shopping", label: "🛍️ 쇼핑" },
  { value: "tip", label: "💡 꿀팁" },
];

export function ScrapModal({
  open,
  defaultCity = "파리",
  onClose,
  onCreated,
}: ScrapModalProps) {
  const [city, setCity] = useState<ScrapCity>(
    defaultCity === "전체" ? "파리" : defaultCity
  );
  const [category, setCategory] = useState<ScrapCategory>("restaurant");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [memo, setMemo] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCity(defaultCity === "전체" ? "파리" : defaultCity);
    setErrorMessage(null);
  }, [open, defaultCity]);

  function resetAndClose() {
    setTitle("");
    setUrl("");
    setMemo("");
    setErrorMessage(null);
    onClose();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    const trimmedUrl = url.trim();
    const normalizedUrl =
      trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)
        ? `https://${trimmedUrl}`
        : trimmedUrl;

    if (!title.trim()) {
      setErrorMessage("제목을 입력해 주세요.");
      return;
    }
    if (!normalizedUrl) {
      setErrorMessage("링크 URL을 붙여넣어 주세요.");
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/scraps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city,
          category,
          title: title.trim(),
          url: normalizedUrl,
          memo: memo.trim() || null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        scrap?: ScrappedLink;
        message?: string;
      };

      if (!response.ok || !data.scrap) {
        setErrorMessage(data.message ?? "스크랩 저장에 실패했습니다.");
        return;
      }

      onCreated(data.scrap);
      resetAndClose();
    } catch {
      setErrorMessage("네트워크 오류가 발생했습니다.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <ResponsiveModal
      open={open}
      onClose={resetAndClose}
      title="링크 빠르게 스크랩"
      description="블로그, 인스타, 구글맵, 예약 사이트 링크를 모아두고 함께 투표해 보세요."
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={resetAndClose}
            disabled={isSaving}
            className="h-10 px-4 rounded-xl border border-border bg-surface hover:bg-surface-subtle text-sm font-medium text-ink-secondary transition-colors cursor-pointer"
          >
            취소
          </button>
          <button
            type="submit"
            form="scrap-create-form"
            disabled={isSaving}
            className="h-10 px-5 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>저장 중...</span>
              </>
            ) : (
              <span>스크랩 저장</span>
            )}
          </button>
        </div>
      }
    >
      <form
        id="scrap-create-form"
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

        <div>
          <label
            htmlFor="scrap-url"
            className="block text-xs font-semibold text-ink-secondary mb-1.5"
          >
            링크 URL
          </label>
          <input
            id="scrap-url"
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://maps.app.goo.gl/... 또는 블로그/인스타 링크"
            autoFocus
            className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
          />
        </div>

        <div>
          <label
            htmlFor="scrap-title"
            className="block text-xs font-semibold text-ink-secondary mb-1.5"
          >
            제목
          </label>
          <input
            id="scrap-title"
            type="text"
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="예: 파리 마레지구 부이용 샤르티에"
            className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="scrap-city"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              도시
            </label>
            <select
              id="scrap-city"
              value={city}
              onChange={(e) => setCity(e.target.value as ScrapCity)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="scrap-category"
              className="block text-xs font-semibold text-ink-secondary mb-1.5"
            >
              카테고리
            </label>
            <select
              id="scrap-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ScrapCategory)}
              className="w-full h-11 md:h-10 px-3 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="scrap-memo"
            className="block text-xs font-semibold text-ink-secondary mb-1.5"
          >
            한줄 메모 (선택)
          </label>
          <textarea
            id="scrap-memo"
            rows={2}
            maxLength={500}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="오픈런 팁, 추천 메뉴, 예약 필요 여부 등"
            className="w-full px-3 py-2.5 rounded-xl border border-border-strong bg-surface text-base md:text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand resize-none"
          />
        </div>
      </form>
    </ResponsiveModal>
  );
}
