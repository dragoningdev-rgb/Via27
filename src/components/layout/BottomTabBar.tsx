"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { MOBILE_TAB_ITEMS } from "@/components/layout/TopHeader";

export function BottomTabBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="하단 내비게이션"
      className="md:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-border pb-safe"
    >
      <div className="grid grid-cols-5 h-[60px]">
        {MOBILE_TAB_ITEMS.map((item) => {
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
                isActive ? "text-brand" : "text-ink-muted hover:text-ink-secondary"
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
      </div>
    </nav>
  );
}
