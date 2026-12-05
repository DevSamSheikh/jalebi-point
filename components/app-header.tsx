"use client";

import Link from "next/link";
import { Store } from "lucide-react";

import { LanguageToggle } from "@/components/language-toggle";
import { useTranslation } from "@/components/language-provider";
import { SyncStatusIndicator } from "@/components/sync-status-indicator";

type AppHeaderProps = {
  shopName: string;
};

export function AppHeader({ shopName }: AppHeaderProps) {
  const { t } = useTranslation();

  return (
    <header className="lg:hidden sticky top-0 z-40 border-b border-orange-100/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-18 w-full max-w-6xl items-center justify-between gap-2 px-4 sm:h-20 sm:gap-3 sm:px-6">
        <Link
          href="/generate-token"
          className="flex min-w-0 items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2 sm:gap-3"
          aria-label={shopName}
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-linear-to-br from-orange-500 to-orange-600 text-white shadow-lg shadow-orange-600/20 sm:size-12">
            <Store className="size-5 sm:size-6" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-lg font-extrabold tracking-tight text-stone-900 sm:text-xl">
              {shopName}
            </span>
            <span className="block truncate text-xs font-medium text-stone-500 sm:text-sm">
              {t("header.shopManager")}
            </span>
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <SyncStatusIndicator />
          <LanguageToggle />
        </div>
      </div>
    </header>
  );
}
