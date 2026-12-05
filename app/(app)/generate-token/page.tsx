import type { Metadata } from "next";

import { GenerateTokenScreen } from "@/app/(app)/generate-token/generate-token-screen";

export const metadata: Metadata = {
  title: "Generate Token",
};

export default function GenerateTokenPage() {
  return <GenerateTokenScreen />;
}
