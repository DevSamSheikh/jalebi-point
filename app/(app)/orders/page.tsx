import type { Metadata } from "next";
import { ClipboardList } from "lucide-react";

import { PagePlaceholder } from "@/components/page-placeholder";

export const metadata: Metadata = {
  title: "Orders",
};

export default function OrdersPage() {
  return (
    <PagePlaceholder
      icon={ClipboardList}
      title="Orders"
      description="Track every order from the counter to pickup without losing the details."
      features={[
        "View today's orders in a clear, readable list.",
        "Open an order to see items, totals in Rs, and status.",
        "Filter pending, ready, and completed orders.",
      ]}
    />
  );
}
