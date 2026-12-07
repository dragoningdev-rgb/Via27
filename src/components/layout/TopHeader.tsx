"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Plane,
  Lock,
  Loader2,
  LayoutDashboard,
  Building2,
  SlidersHorizontal,
  CalendarCheck2,
  Bookmark,
  Calculator,
  Wallet,
  CloudSun,
  ShieldAlert,
} from "lucide-react";

import { QuotaPill } from "@/components/layout/QuotaPill";
import type { QuotaStatus } from "@/types/database";

export const QUOTA_UPDATED_EVENT = "via27:quota-updated";

export function dispatchQuotaUpdated(quota: QuotaStatus): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<QuotaStatus>(QUOTA_UPDATED_EVENT, { detail: quota })
    );
  }
}

export const PRIMARY_NAV_ITEMS = [
  { href: "/", label: "대시보드", icon: LayoutDashboard },
  { href: "/flights", label: "항공권", icon: Plane },
  { href: "/hotels", label: "호텔", icon: Building2 },
  { href: "/bookings", label: "예매", icon: CalendarCheck2 },
  { href: "/scrap", label: "스크랩", icon: Bookmark },
  { href: "/ledger", label: "가계부", icon: Wallet },
] as const;

export const SECONDARY_TOOL_ITEMS = [
  {
    href: "/passes",
    label: "스위스 패스",
    description: "트래블패스 vs 반액카드",
    icon: Calculator,
    danger: false,
  },
  {
    href: "/destinations",
    label: "웹캠·휴무일",
    description: "실시간 시야 & 공휴일",
    icon: CloudSun,
    danger: false,
  },
  {
    href: "/sos",
    label: "SOS 비상카드",
    description: "대사관 · 112 · 여권금고",
    icon: ShieldAlert,
    danger: true,
  },
  {
    href: "/settings",
    label: "알림·설정",
    description: "쿼터 · 텔레그램 · 기준",
    icon: SlidersHorizontal,
    danger: false,
  },
] as const;

interface TopHeaderProps {
  quotaUsed?: number;
  quotaLimit?: number;
}

export function TopHeader({
  quotaUsed = 0,
  quotaLimit = 250,
}: TopHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [liveQuota, setLiveQuota] = useState<{ used: number; limit: number }>({
    used: quotaUsed,
    limit: quotaLimit,
  });

  useEffect(() => {
    let cancelled = false;

    async function loadQuota() {
      try {
        const res = await fetch("/api/quota", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as QuotaStatus;
        if (
          !cancelled &&
          typeof data.used === "number" &&
          typeof data.limit === "number"
        ) {
          setLiveQuota({ used: data.used, limit: data.limit });
        }
      } catch {
        // Silently keep last known quota if offline
      }
    }

    void loadQuota();

    function handleQuotaEvent(event: Event) {
      const customEvent = event as CustomEvent<QuotaStatus>;
      if (customEvent.detail) {
        setLiveQuota({
          used: customEvent.detail.used,
          limit: customEvent.detail.limit,
        });
      }
    }

    window.addEventListener(QUOTA_UPDATED_EVENT, handleQuotaEvent);
    return () => {
      cancelled = true;
      window.removeEventListener(QUOTA_UPDATED_EVENT, handleQuotaEvent);
    };
  }, []);

  async function handleLogout() {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-border pt-safe">
      <div className="max-w-[1120px] mx-auto h-14 px-4 md:px-6 flex items-center justify-between gap-2">
        {/* Brand */}
        <Link
          href="/"
          className="flex items-center gap-2 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-lg"
        >
          <span className="w-8 h-8 rounded-xl bg-brand-soft border border-atl-border flex items-center justify-center text-brand">
            <Plane className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-bold tracking-tight text-ink-primary">
              Via27
            </span>
            <span className="hidden lg:inline text-[11px] font-medium text-ink-muted">
              2027 Europe
            </span>
          </div>
        </Link>

        {/* Desktop Primary Segmented Navigation */}
        <nav
          aria-label="주요 메뉴"
          className="hidden md:flex items-center gap-0.5 rounded-xl bg-surface-subtle p-1 border border-border/70"
        >
          {PRIMARY_NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`px-2.5 lg:px-3 py-1.5 rounded-lg text-xs lg:text-sm font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? "bg-surface text-brand shadow-xs font-semibold"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right: Secondary Tool Icons + Quota + Lock */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Desktop secondary tools */}
          <div className="hidden md:flex items-center gap-1">
            {SECONDARY_TOOL_ITEMS.map((tool) => {
              const Icon = tool.icon;
              const isActive = pathname.startsWith(tool.href);
              return (
                <Link
                  key={tool.href}
                  href={tool.href}
                  title={tool.label}
                  aria-label={tool.label}
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors ${
                    isActive
                      ? tool.danger
                        ? "bg-rise-bg text-rise-text border-rise-border"
                        : "bg-brand-soft text-brand border-atl-border"
                      : tool.danger
                        ? "bg-surface text-rise-text border-rise-border/70 hover:bg-rise-bg"
                        : "bg-surface text-ink-secondary border-border hover:bg-surface-subtle hover:text-ink-primary"
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </Link>
              );
            })}
          </div>

          <div className="md:hidden">
            <QuotaPill
              used={liveQuota.used}
              limit={liveQuota.limit}
              variant="compact"
            />
          </div>
          <div className="hidden xl:block">
            <QuotaPill
              used={liveQuota.used}
              limit={liveQuota.limit}
              variant="detailed"
            />
          </div>
          <div className="hidden md:block xl:hidden">
            <QuotaPill
              used={liveQuota.used}
              limit={liveQuota.limit}
              variant="compact"
            />
          </div>

          {/* Mobile 1-tap SOS button */}
          <Link
            href="/sos"
            title="SOS 비상 카드"
            aria-label="SOS 비상 카드"
            className="md:hidden w-9 h-9 rounded-xl border border-rise-border bg-rise-bg text-rise-text flex items-center justify-center transition-colors"
          >
            <ShieldAlert className="w-4 h-4" aria-hidden="true" />
          </Link>

          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={isLoggingOut}
            title="잠금 (로그아웃)"
            aria-label="잠금 (로그아웃)"
            className="w-9 h-9 rounded-xl border border-border bg-surface hover:bg-surface-subtle text-ink-secondary hover:text-ink-primary flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isLoggingOut ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Lock className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
