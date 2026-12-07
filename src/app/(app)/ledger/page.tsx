import type { Metadata } from "next";
import { Suspense } from "react";

import { LedgerClient } from "@/components/ledger/LedgerClient";

export const metadata: Metadata = {
  title: "지출 가계부",
};

export default function LedgerPage() {
  return (
    <Suspense
      fallback={
        <div className="h-64 rounded-2xl bg-surface border border-border animate-pulse" />
      }
    >
      <LedgerClient />
    </Suspense>
  );
}
