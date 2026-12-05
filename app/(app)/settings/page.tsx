import type { Metadata } from "next";

import { SettingsScreen } from "@/app/(app)/settings/settings-screen";

export const metadata: Metadata = {
  title: "Settings",
};

export default function SettingsPage() {
  return <SettingsScreen />;
}
