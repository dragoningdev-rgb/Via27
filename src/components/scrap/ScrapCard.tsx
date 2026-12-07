"use client";

import { CheckCircle2, ExternalLink, Sparkles, Trash2 } from "lucide-react";

import type {
  CoupleVote,
  ScrapCategory,
  ScrappedLink,
} from "@/types/database";

export type CoupleIdentity = "a" | "b";

interface ScrapCardProps {
  scrap: ScrappedLink;
  activeUser: CoupleIdentity;
  isUpdating: boolean;
  onVote: (scrapId: string, vote: CoupleVote) => void;
  onToggleConfirm: (scrapId: string, confirmed: boolean) => void;
  onDelete: (scrapId: string) => void;
}

const CATEGORY_LABELS: Record<ScrapCategory, string> = {
  stay: "숙소",
  restaurant: "맛집",
  spot: "스팟",
  shopping: "쇼핑",
  tip: "꿀팁",
};

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function voteChipLabel(vote: CoupleVote): string {
  if (vote === "want") return "❤️";
  if (vote === "hold") return "🤔";
  return "—";
}

export function ScrapCard({
  scrap,
  activeUser,
  isUpdating,
  onVote,
  onToggleConfirm,
  onDelete,
}: ScrapCardProps) {
  const isBothWant =
    scrap.vote_user_a === "want" && scrap.vote_user_b === "want";
  const myVote = activeUser === "a" ? scrap.vote_user_a : scrap.vote_user_b;

  function handleVoteClick(target: "want" | "hold") {
    const nextVote: CoupleVote = myVote === target ? "none" : target;
    onVote(scrap.id, nextVote);
  }

  return (
    <article
      className={`rounded-2xl p-4 flex flex-col gap-3 transition-all border ${
        isBothWant
          ? "bg-amber-50/35 border-amber-300 ring-1 ring-amber-200/70 shadow-xs"
          : "bg-surface border-border"
      }`}
    >
      {/* Badges + Actions */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-brand-soft text-brand border border-atl-border">
            {scrap.city}
          </span>
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-surface-subtle text-ink-secondary border border-border/70">
            {CATEGORY_LABELS[scrap.category]}
          </span>
          {isBothWant && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              둘 다 찜!
            </span>
          )}
          {scrap.is_final_confirmed && (
            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-drop-bg text-drop-text border border-drop-border">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              확정
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onToggleConfirm(scrap.id, !scrap.is_final_confirmed)}
            title={scrap.is_final_confirmed ? "확정 해제" : "일정 확정"}
            className={`h-7 px-2 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
              scrap.is_final_confirmed
                ? "bg-drop-bg text-drop-text border-drop-border"
                : "bg-surface text-ink-muted border-border hover:text-ink-primary"
            }`}
          >
            {scrap.is_final_confirmed ? "확정됨" : "확정"}
          </button>
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onDelete(scrap.id)}
            aria-label={`${scrap.title} 삭제`}
            className="w-7 h-7 rounded-lg border border-border bg-surface hover:bg-rise-bg hover:text-rise-text hover:border-rise-border text-ink-muted flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Title & External Link */}
      <div className="space-y-1">
        <a
          href={scrap.url}
          target="_blank"
          rel="noopener noreferrer"
          className="group inline-flex items-start gap-1.5 text-sm font-semibold text-ink-primary hover:text-brand leading-snug"
        >
          <span>{scrap.title}</span>
          <ExternalLink
            className="w-3.5 h-3.5 text-ink-muted group-hover:text-brand shrink-0 mt-0.5"
            aria-hidden="true"
          />
        </a>
        <p className="text-[11px] text-ink-muted truncate">
          {getHostname(scrap.url)}
        </p>
      </div>

      {scrap.memo && (
        <p className="text-xs text-ink-secondary leading-relaxed">
          {scrap.memo}
        </p>
      )}

      {/* Partner Vote Status + Interactive Buttons */}
      <div className="mt-auto pt-2.5 border-t border-border/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-ink-secondary">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-subtle border border-border/70">
            <span>용중 👦</span>
            <span>{voteChipLabel(scrap.vote_user_a)}</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-subtle border border-border/70">
            <span>아리 👧</span>
            <span>{voteChipLabel(scrap.vote_user_b)}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => handleVoteClick("want")}
            className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
              myVote === "want"
                ? "bg-rose-50 text-rose-600 border-rose-200"
                : "bg-surface text-ink-secondary border-border hover:bg-surface-subtle"
            }`}
          >
            ❤️ 가고 싶어요
          </button>
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => handleVoteClick("hold")}
            className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
              myVote === "hold"
                ? "bg-slate-200/80 text-ink-primary border-border-strong"
                : "bg-surface text-ink-secondary border-border hover:bg-surface-subtle"
            }`}
          >
            🤔 보류
          </button>
        </div>
      </div>
    </article>
  );
}
