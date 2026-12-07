"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Bookmark, Plus, Sparkles } from "lucide-react";

import {
  ScrapCard,
  type CoupleIdentity,
} from "@/components/scrap/ScrapCard";
import { ScrapModal } from "@/components/scrap/ScrapModal";
import type { CoupleVote, ScrapCity, ScrappedLink } from "@/types/database";

const STORAGE_KEY = "via27_couple_user";

const CITY_PILLS: ScrapCity[] = [
  "전체",
  "로마",
  "남부",
  "나폴리",
  "스위스",
  "안시",
  "파리",
  "기타",
];

export function ScrapClient() {
  const [scraps, setScraps] = useState<ScrappedLink[]>([]);
  const [selectedCity, setSelectedCity] = useState<ScrapCity>("전체");
  const [onlyMatched, setOnlyMatched] = useState(false);
  const [activeUser, setActiveUser] = useState<CoupleIdentity>("a");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [updatingIds, setUpdatingIds] = useState<Record<string, boolean>>({});
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "a" || saved === "b") {
        setActiveUser(saved);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  function handleSelectUser(user: CoupleIdentity) {
    setActiveUser(user);
    try {
      window.localStorage.setItem(STORAGE_KEY, user);
    } catch {
      // Ignore storage errors
    }
  }

  const loadScraps = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/scraps", { cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as {
        scraps?: ScrappedLink[];
        message?: string;
      };
      if (!res.ok || !data.scraps) {
        setLoadError(data.message ?? "스크랩 목록을 불러오지 못했습니다.");
        return;
      }
      setScraps(data.scraps);
    } catch {
      setLoadError("네트워크 오류로 스크랩 목록을 불러오지 못했습니다.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadScraps();
  }, [loadScraps]);

  const countsByCity = useMemo(() => {
    const map: Record<ScrapCity, number> = {
      전체: scraps.length,
      로마: 0,
      남부: 0,
      나폴리: 0,
      스위스: 0,
      안시: 0,
      파리: 0,
      기타: 0,
    };
    for (const s of scraps) {
      if (s.city !== "전체") {
        map[s.city] += 1;
      }
    }
    return map;
  }, [scraps]);

  const matchedCount = useMemo(
    () =>
      scraps.filter(
        (s) => s.vote_user_a === "want" && s.vote_user_b === "want"
      ).length,
    [scraps]
  );

  const visibleScraps = useMemo(() => {
    return scraps.filter((s) => {
      if (selectedCity !== "전체" && s.city !== selectedCity) return false;
      if (
        onlyMatched &&
        !(s.vote_user_a === "want" && s.vote_user_b === "want")
      ) {
        return false;
      }
      return true;
    });
  }, [scraps, selectedCity, onlyMatched]);

  async function patchScrap(
    scrapId: string,
    payload: Partial<
      Pick<ScrappedLink, "vote_user_a" | "vote_user_b" | "is_final_confirmed">
    >
  ) {
    setUpdatingIds((prev) => ({ ...prev, [scrapId]: true }));
    try {
      const res = await fetch(`/api/scraps/${scrapId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        scrap?: ScrappedLink;
      };
      if (res.ok && data.scrap) {
        const updated = data.scrap;
        setScraps((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
      }
    } finally {
      setUpdatingIds((prev) => ({ ...prev, [scrapId]: false }));
    }
  }

  function handleVote(scrapId: string, vote: CoupleVote) {
    const payload =
      activeUser === "a" ? { vote_user_a: vote } : { vote_user_b: vote };
    void patchScrap(scrapId, payload);
  }

  function handleToggleConfirm(scrapId: string, confirmed: boolean) {
    void patchScrap(scrapId, { is_final_confirmed: confirmed });
  }

  async function handleDelete(scrapId: string) {
    setUpdatingIds((prev) => ({ ...prev, [scrapId]: true }));
    try {
      const res = await fetch(`/api/scraps/${scrapId}`, { method: "DELETE" });
      if (res.ok) {
        setScraps((prev) => prev.filter((item) => item.id !== scrapId));
      }
    } finally {
      setUpdatingIds((prev) => ({ ...prev, [scrapId]: false }));
    }
  }

  return (
    <div className="space-y-5">
      {/* Header + Couple Identity Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-ink-muted">
            도시별 링크 스크랩 &amp; 커플 투표 보드
          </p>
          <h1 className="text-xl font-bold text-ink-primary mt-0.5">
            스크랩 보드
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="투표자 선택"
            className="inline-flex items-center rounded-xl bg-surface-subtle p-1 border border-border"
          >
            <button
              type="button"
              onClick={() => handleSelectUser("a")}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeUser === "a"
                  ? "bg-surface text-brand shadow-xs"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              용중 👦
            </button>
            <button
              type="button"
              onClick={() => handleSelectUser("b")}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeUser === "b"
                  ? "bg-surface text-brand shadow-xs"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              아리 👧
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="h-10 px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>링크 추가</span>
          </button>
        </div>
      </div>

      {/* City Filter Pills + Matched Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="도시 필터"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 -mx-1 px-1"
        >
          {CITY_PILLS.map((city) => {
            const active = selectedCity === city;
            return (
              <button
                key={city}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCity(city)}
                className={`h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? "bg-brand text-white"
                    : "bg-surface text-ink-secondary border border-border hover:bg-surface-subtle"
                }`}
              >
                <span>{city}</span>
                <span
                  className={`text-[11px] num ${
                    active ? "text-white/85" : "text-ink-muted"
                  }`}
                >
                  {countsByCity[city]}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setOnlyMatched((prev) => !prev)}
          className={`h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 border transition-colors cursor-pointer ${
            onlyMatched
              ? "bg-amber-100 text-amber-800 border-amber-300"
              : "bg-surface text-ink-secondary border-border hover:bg-surface-subtle"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="num">둘 다 찜 ({matchedCount})</span>
        </button>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
          {[0, 1, 2].map((i) => (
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
              <p className="font-semibold">스크랩을 불러오지 못했습니다</p>
              <p className="text-xs mt-1">{loadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadScraps()}
            className="h-9 px-3.5 rounded-xl bg-surface border border-rise-border text-xs font-semibold text-rise-text cursor-pointer"
          >
            다시 시도
          </button>
        </div>
      ) : visibleScraps.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-border p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-brand-soft border border-atl-border flex items-center justify-center text-brand mx-auto">
            <Bookmark className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-ink-primary">
              저장된 스크랩이 없습니다
            </p>
            <p className="text-xs text-ink-secondary">
              맛집·스팟·숙소 링크를 저장하고 용중·아리가 각자 &apos;❤️ 가고 싶어요&apos;를 눌러 후보를 좁혀보세요.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="h-10 px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>첫 링크 스크랩하기</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleScraps.map((scrap) => (
            <ScrapCard
              key={scrap.id}
              scrap={scrap}
              activeUser={activeUser}
              isUpdating={Boolean(updatingIds[scrap.id])}
              onVote={handleVote}
              onToggleConfirm={handleToggleConfirm}
              onDelete={(id) => void handleDelete(id)}
            />
          ))}
        </div>
      )}

      <ScrapModal
        open={isModalOpen}
        defaultCity={selectedCity}
        onClose={() => setIsModalOpen(false)}
        onCreated={(created) => setScraps((prev) => [created, ...prev])}
      />
    </div>
  );
}
