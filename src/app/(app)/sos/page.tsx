import type { Metadata } from "next";

import { SosClient } from "@/components/sos/SosClient";

export const metadata: Metadata = {
  title: "SOS 비상 카드",
};

export default function SosPage() {
  return <SosClient />;
}
