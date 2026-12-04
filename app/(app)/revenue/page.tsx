import type { Metadata } from "next";

import { RevenueClient } from "@/app/(app)/revenue/revenue-client";
import { getRevenueData } from "@/lib/revenue/actions";

export const metadata: Metadata = {
  title: "Revenue",
};

export const instant = false;

export default async function RevenuePage() {
  const initialData = await getRevenueData("today");

  return <RevenueClient initialPeriod="today" initialData={initialData} />;
}
