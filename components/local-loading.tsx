"use client";

import { Loader2 } from "lucide-react";

import { useTranslation } from "@/components/language-provider";

export function LocalLoading() {
  const { t } = useTranslation();

  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="flex min-h-64 flex-col items-center justify-center gap-3 text-sm font-semibold text-stone-500"
    >
      <Loader2 className="size-6 animate-spin text-orange-600" aria-hidden="true" />
      {t("sync.loading")}
    </div>
  );
}
