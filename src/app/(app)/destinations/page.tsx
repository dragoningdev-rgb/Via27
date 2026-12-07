import type { Metadata } from "next";

import { DestinationsClient } from "@/components/destinations/DestinationsClient";

export const metadata: Metadata = {
  title: "웹캠·휴무일",
};

export default function DestinationsPage() {
  return <DestinationsClient />;
}
