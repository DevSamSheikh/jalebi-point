import type { Metadata } from "next";

import { ClosingClient } from "@/app/(app)/closing/closing-client";
import { getClosingDay, getClosingHistory } from "@/lib/closing/actions";
import { karachiDateKey } from "@/lib/orders/format";

export const metadata: Metadata = {
  title: "Closing",
};

export default async function ClosingPage() {
  const dateKey = karachiDateKey();
  const [initialDay, initialHistory] = await Promise.all([
    getClosingDay(dateKey),
    getClosingHistory(),
  ]);

  return (
    <ClosingClient initialDay={initialDay} initialHistory={initialHistory} />
  );
}
