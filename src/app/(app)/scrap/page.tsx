import type { Metadata } from "next";

import { ScrapClient } from "@/components/scrap/ScrapClient";

export const metadata: Metadata = {
  title: "스크랩 보드",
};

export default function ScrapPage() {
  return <ScrapClient />;
}
