import type { Metadata } from "next";
import { Settings } from "lucide-react";

import { PagePlaceholder } from "@/components/page-placeholder";

export const metadata: Metadata = {
  title: "Settings",
};

export default function SettingsPage() {
  return (
    <PagePlaceholder
      icon={Settings}
      title="Settings"
      description="Manage shop details, staff access, and app preferences in one place."
      features={[
        "Update the shop name and contact details.",
        "Manage staff access when sign-in is added.",
        "Keep the shop timezone set to Asia/Karachi.",
      ]}
    />
  );
}
