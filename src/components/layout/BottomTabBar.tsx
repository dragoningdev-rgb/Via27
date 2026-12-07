"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bookmark,
  Building2,
  CalendarCheck2,
  LayoutDashboard,
  LayoutGrid,
  Plane,
  Wallet,
} from "lucide-react";

import { SECONDARY_TOOL_ITEMS } from "@/components/layout/TopHeader";
import { ResponsiveModal } from "@/components/ui/ResponsiveModal";

const MOBILE_PRIMARY_TABS = [
  { href: "/", label: "대시보드", icon: LayoutDashboard },
  { href: "/flights", label: "항공권", icon: Plane },
  { href: "/hotels", label: "호텔", icon: Building2 },
  { href: "/ledger", label: "가계부", icon: Wallet },
] as const;

const MORE_DRAWER_ITEMS = [
  {
    href: "/bookings",
    label: "예매 캘린더",
    description: "기차 · 페리 · 투어 D-Day",
    icon: CalendarCheck2,
    danger: false,
  },
  {
    href: "/scrap",
    label: "스크랩 보드",
    description: "커플 링크 공유 & 투표",
    icon: Bookmark,
    danger: false,
  },
  ...SECONDARY_TOOL_ITEMS,
] as const;

export function BottomTabBar() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  const isMoreActive = MORE_DRAWER_ITEMS.some((item) =>
    pathname.startsWith(item.href)
  );

  return (
    <>
      <nav
        aria-label="하단 내비게이션"
        className="md:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-border pb-safe"
      >
        <div className="grid grid-cols-5 h-[60px]">
          {MOBILE_PRIMARY_TABS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  isActive
                    ? "text-brand"
                    : "text-ink-muted hover:text-ink-secondary"
                }`}
              >
                <Icon
                  className="w-5 h-5"
                  strokeWidth={isActive ? 2.25 : 1.75}
                  aria-hidden="true"
                />
                <span
                  className={`text-[10px] leading-none ${
                    isActive ? "font-semibold" : "font-medium"
                  }`}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="여행 도구 더보기"
            className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              isMoreActive || moreOpen
                ? "text-brand"
                : "text-ink-muted hover:text-ink-secondary"
            }`}
          >
            <LayoutGrid
              className="w-5 h-5"
              strokeWidth={isMoreActive || moreOpen ? 2.25 : 1.75}
              aria-hidden="true"
            />
            <span
              className={`text-[10px] leading-none ${
                isMoreActive || moreOpen ? "font-semibold" : "font-medium"
              }`}
            >
              더보기
            </span>
          </button>
        </div>
      </nav>

      <ResponsiveModal
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Via27 여행 도구"
        description="예매 스나이퍼, 스크랩 보드, 패스 계산기, 웹캠, SOS 비상카드"
      >
        <div className="grid grid-cols-2 gap-2.5">
          {MORE_DRAWER_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMoreOpen(false)}
                className={`rounded-2xl border p-3.5 flex flex-col gap-2 transition-colors ${
                  active
                    ? item.danger
                      ? "bg-rise-bg border-rise-border"
                      : "bg-brand-soft border-atl-border"
                    : item.danger
                      ? "bg-rise-bg/40 border-rise-border/70 hover:bg-rise-bg"
                      : "bg-surface border-border hover:bg-surface-subtle"
                }`}
              >
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    item.danger
                      ? "bg-rise-bg text-rise-text border border-rise-border"
                      : "bg-brand-soft text-brand border border-atl-border"
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-bold text-ink-primary">
                    {item.label}
                  </p>
                  <p className="text-[11px] text-ink-muted mt-0.5">
                    {item.description}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </ResponsiveModal>
    </>
  );
}
