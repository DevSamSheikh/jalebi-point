import type { Metadata } from "next";
import { TrendingUp } from "lucide-react";

import { PagePlaceholder } from "@/components/page-placeholder";

export const metadata: Metadata = {
  title: "Revenue",
};

export default function RevenuePage() {
  return (
    <PagePlaceholder
      icon={TrendingUp}
      title="Revenue"
      description="See daily earnings, order counts, and shop trends at a glance."
      features={[
        "Review daily and monthly revenue in Rs.",
        "Compare order counts and average order value.",
        "Spot the best-selling products for the shop.",
      ]}
    />
  );
}
