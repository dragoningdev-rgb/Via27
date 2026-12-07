import type { Metadata } from "next";

import { HotelsClient } from "@/components/hotels/HotelsClient";

export const metadata: Metadata = {
  title: "호텔",
};

export default function HotelsPage() {
  return <HotelsClient />;
}
