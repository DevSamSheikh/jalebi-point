import type { Metadata } from "next";

import { RevenueScreen } from "@/app/(app)/revenue/revenue-screen";

export const metadata: Metadata = {
  title: "Revenue",
};

export default function RevenuePage() {
  return <RevenueScreen />;
}
