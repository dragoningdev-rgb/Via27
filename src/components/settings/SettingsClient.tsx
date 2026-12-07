"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";

import { dispatchQuotaUpdated } from "@/components/layout/TopHeader";
import { AlertHistoryTable } from "@/components/settings/AlertHistoryTable";
import { GlobalSettingsForm } from "@/components/settings/GlobalSettingsForm";
import { QuotaBreakdownCard } from "@/components/settings/QuotaBreakdownCard";
import {
  TelegramTestCard,
  type TelegramSummaryDto,
} from "@/components/settings/TelegramTestCard";
import type { AlertLog, AppSettings, QuotaStatus } from "@/types/database";

interface SettingsPayload {
  settings?: AppSettings;
  telegram?: TelegramSummaryDto;
  message?: string;
}

export function SettingsClient() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [telegramSummary, setTelegramSummary] = useState<TelegramSummaryDto>({
    configured: false,
    bot_token_preview: null,
    chat_id_preview: null,
  });
  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  const [alerts, setAlerts] = useState<AlertLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);

    try {
      const [settingsRes, quotaRes, alertsRes] = await Promise.all([
        fetch("/api/settings", { cache: "no-store" }),
        fetch("/api/quota", { cache: "no-store" }),
        fetch("/api/alerts?limit=50", { cache: "no-store" }),
      ]);

      const settingsJson = (await settingsRes
        .json()
        .catch(() => ({}))) as SettingsPayload;
      const quotaJson = (await quotaRes
        .json()
        .catch(() => ({}))) as QuotaStatus;
      const alertsJson = (await alertsRes.json().catch(() => ({}))) as {
        alerts?: AlertLog[];
      };

      if (!settingsRes.ok || !settingsJson.settings) {
        setLoadError(settingsJson.message ?? "설정을 불러오지 못했습니다.");
        return;
      }

      setSettings(settingsJson.settings);
      if (settingsJson.telegram) {
        setTelegramSummary(settingsJson.telegram);
      }
      if (quotaRes.ok && typeof quotaJson.used === "number") {
        setQuota(quotaJson);
        dispatchQuotaUpdated(quotaJson);
      }
      if (alertsRes.ok && Array.isArray(alertsJson.alerts)) {
        setAlerts(alertsJson.alerts);
      }
    } catch {
      setLoadError("네트워크 오류로 설정 데이터를 불러오지 못했습니다.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function handleSettingsUpdated(updated: AppSettings) {
    setSettings(updated);
    // Refresh quota pill if limit/reserve changed
    void fetch("/api/quota", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<QuotaStatus>) : null))
      .then((nextQuota) => {
        if (nextQuota) {
          setQuota(nextQuota);
          dispatchQuotaUpdated(nextQuota);
        }
      });
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold tracking-wide text-ink-muted">
          월간 API 쿼터 · 텔레그램 알림 · 모니터링 기준
        </p>
        <h1 className="text-xl font-bold text-ink-primary mt-0.5">
          알림 및 설정
        </h1>
      </div>

      {isLoading ? (
        <div className="space-y-5 animate-pulse">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="h-52 rounded-2xl bg-surface border border-border" />
            <div className="h-52 rounded-2xl bg-surface border border-border" />
          </div>
          <div className="h-56 rounded-2xl bg-surface border border-border" />
        </div>
      ) : loadError || !settings ? (
        <div
          role="alert"
          className="rounded-2xl bg-rise-bg border border-rise-border p-5 flex items-start justify-between gap-4"
        >
          <div className="flex items-start gap-2.5 text-sm text-rise-text">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">설정을 불러오지 못했습니다</p>
              <p className="text-xs mt-1">{loadError ?? "알 수 없는 오류"}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="h-9 px-3.5 rounded-xl bg-surface border border-rise-border text-xs font-semibold text-rise-text hover:bg-white transition-colors shrink-0 cursor-pointer"
          >
            다시 시도
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <TelegramTestCard
              summary={telegramSummary}
              alertsEnabled={settings.telegram_alerts_enabled}
            />
            {quota && <QuotaBreakdownCard quota={quota} />}
          </div>

          <GlobalSettingsForm
            settings={settings}
            onUpdated={handleSettingsUpdated}
          />

          <AlertHistoryTable alerts={alerts} />
        </div>
      )}
    </div>
  );
}
