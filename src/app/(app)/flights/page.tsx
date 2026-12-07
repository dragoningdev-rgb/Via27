import type { Metadata } from "next";

import { FlightsClient } from "@/components/flights/FlightsClient";

export const metadata: Metadata = {
  title: "항공권",
};

export default function FlightsPage() {
  return <FlightsClient />;
}
