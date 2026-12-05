import type { Metadata } from "next";

import { ClosingScreen } from "@/app/(app)/closing/closing-screen";

export const metadata: Metadata = {
  title: "Closing",
};

export default function ClosingPage() {
  return <ClosingScreen />;
}
