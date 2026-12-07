"use client";

import { useState } from "react";
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Loader2,
  Send,
} from "lucide-react";

export interface TelegramSummaryDto {
  configured: boolean;
  bot_token_preview: string | null;
  chat_id_preview: string | null;
}

interface TelegramTestCardProps {
  summary: TelegramSummaryDto;
  alertsEnabled: boolean;
}

export function TelegramTestCard({
  summary,
  alertsEnabled,
}: TelegramTestCardProps) {
  const [isSending, setIsSending] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function handleTestSend() {
    if (isSending) return;
    setIsSending(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/settings/test-telegram", {
        method: "POST",
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };

      if (response.ok && data.ok) {
        setFeedback({
          type: "success",
          text: "텔레그램 테스트 메시지를 전송했습니다. 채팅방을 확인해 주세요.",
        });
      } else {
        setFeedback({
          type: "error",
          text: data.error ?? "텔레그램 테스트 발송에 실패했습니다.",
        });
      }
    } catch {
      setFeedback({
        type: "error",
        text: "네트워크 오류로 테스트 발송에 실패했습니다.",
      });
    } finally {
      setIsSending(false);
    }
  }

  return (
    <section className="rounded-2xl bg-surface border border-border p-5 flex flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-brand-soft border border-atl-border flex items-center justify-center text-brand">
              <Bell className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-ink-primary">
                텔레그램 알림 연동
              </h2>
              <p className="text-xs text-ink-muted">
                공유 채팅방 실시간 가격 변동 푸시
              </p>
            </div>
          </div>

          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
              summary.configured && alertsEnabled
                ? "bg-drop-bg text-drop-text border-drop-border"
                : summary.configured
                  ? "bg-amber-50 text-amber-700 border-amber-200"
                  : "bg-slate-100 text-slate-600 border-slate-200"
            }`}
          >
            {summary.configured
              ? alertsEnabled
                ? "연결됨"
                : "알림 일시정지"
              : "환경변수 미설정"}
          </span>
        </div>

        <div className="rounded-xl bg-surface-subtle border border-border/70 p-3 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-ink-muted">Bot Token</span>
            <span className="font-mono text-ink-primary">
              {summary.bot_token_preview ?? "미설정"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-ink-muted">Chat ID</span>
            <span className="font-mono text-ink-primary num">
              {summary.chat_id_preview ?? "미설정"}
            </span>
          </div>
        </div>

        {feedback && (
          <div
            role={feedback.type === "error" ? "alert" : "status"}
            className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium ${
              feedback.type === "error"
                ? "bg-rise-bg border-rise-border text-rise-text"
                : "bg-drop-bg border-drop-border text-drop-text"
            }`}
          >
            {feedback.type === "error" ? (
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className="w-4 h-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => void handleTestSend()}
        disabled={isSending}
        className="w-full h-10 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
      >
        {isSending ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>테스트 발송 중...</span>
          </>
        ) : (
          <>
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>텔레그램 테스트 알림 보내기</span>
          </>
        )}
      </button>
    </section>
  );
}
