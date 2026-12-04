"use client";

import { useTranslation } from "@/components/language-provider";

export function SkipLink() {
  const { t } = useTranslation();

  return (
    <a
      href="#main-content"
      className="sr-only rounded-xl bg-orange-700 px-4 py-3 font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-60"
    >
      {t("common.skipToContent")}
    </a>
  );
}
