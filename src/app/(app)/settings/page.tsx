import type { Metadata } from "next";

import { SettingsClient } from "@/components/settings/SettingsClient";

export const metadata: Metadata = {
  title: "알림·설정",
};

export default function SettingsPage() {
  return <SettingsClient />;
}
