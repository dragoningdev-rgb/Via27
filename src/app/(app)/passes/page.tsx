import type { Metadata } from "next";

import { PassesClient } from "@/components/passes/PassesClient";

export const metadata: Metadata = {
  title: "스위스 패스 계산기",
};

export default function PassesPage() {
  return <PassesClient />;
}
