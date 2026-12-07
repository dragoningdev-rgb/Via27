import type { ReactNode } from "react";

import { TopHeader } from "@/components/layout/TopHeader";
import { BottomTabBar } from "@/components/layout/BottomTabBar";

interface AppShellProps {
  children: ReactNode;
  quotaUsed?: number;
  quotaLimit?: number;
}

export function AppShell({
  children,
  quotaUsed = 0,
  quotaLimit = 250,
}: AppShellProps) {
  return (
    <div className="min-h-dvh bg-canvas flex flex-col">
      <TopHeader quotaUsed={quotaUsed} quotaLimit={quotaLimit} />
      <main className="flex-1 w-full max-w-[1120px] mx-auto px-4 md:px-6 pt-4 md:pt-8 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-12">
        {children}
      </main>
      <BottomTabBar />
    </div>
  );
}
