"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { LanguageToggle } from "@/components/language-toggle";
import { useTranslation } from "@/components/language-provider";
import { LogoutButton } from "@/components/logout-button";
import { cn } from "@/lib/utils";
import { navigationItems } from "@/lib/navigation";

type ResponsiveNavProps = {
  shopName: string;
};

export function ResponsiveNav({ shopName }: ResponsiveNavProps) {
  const pathname = usePathname();
  const { t } = useTranslation();

  return (
    <>
      {/* Desktop Top Navigation */}
      <nav
        aria-label="Main navigation"
        className="hidden lg:fixed lg:inset-x-0 lg:top-0 lg:z-50 lg:flex lg:h-20 lg:flex-col lg:border-b lg:border-orange-100 lg:bg-white lg:shadow-[0_4px_32px_-16px_rgba(124,45,18,0.15)]"
      >
        <div className="flex h-full items-center justify-between gap-2 px-4 xl:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-orange-500 to-orange-600 text-white shadow-lg shadow-orange-600/20">
              <svg
                className="size-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                />
              </svg>
            </span>
            <div className="min-w-0">
              <span className="block truncate text-lg font-extrabold tracking-tight text-stone-900">
                {shopName}
              </span>
              <span className="block text-xs font-medium text-stone-500">
                {t("header.shopManager")}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {navigationItems.map((item) => {
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "group flex items-center gap-1.5 rounded-xl px-2 py-2.5 text-[13px] font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2 xl:gap-2 xl:px-3.5 xl:text-sm",
                    isActive
                      ? "bg-orange-50 text-orange-700"
                      : "text-stone-600 hover:bg-orange-50/70 hover:text-orange-700",
                  )}
                >
                  <Icon
                    className="size-5"
                    strokeWidth={isActive ? 2.4 : 2}
                    aria-hidden="true"
                  />
                  <span className="truncate">{t(item.labelKey)}</span>
                </Link>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <LanguageToggle />

            <div className="flex items-center gap-2 rounded-xl bg-orange-50 px-2.5 py-2.5 xl:gap-3 xl:px-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-700">
                <svg
                  className="size-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                  />
                </svg>
              </div>
              <div className="hidden min-w-0 flex-1 xl:block">
                <p className="truncate text-sm font-bold text-stone-900">
                  {t("header.owner")}
                </p>
                <p className="truncate text-xs font-medium text-stone-500">
                  {t("header.adminAccount")}
                </p>
              </div>
              <LogoutButton variant="compact" />
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Main navigation"
        className="lg:hidden fixed inset-x-0 bottom-0 z-50 border-t border-orange-100 bg-white/95 shadow-[0_-12px_32px_-24px_rgba(124,45,18,0.45)] backdrop-blur-md sm:inset-x-0 sm:bottom-5 sm:mx-auto sm:w-[min(680px,calc(100%-3rem))] sm:rounded-2xl sm:border sm:shadow-[0_18px_50px_-20px_rgba(124,45,18,0.45)]"
      >
        <div className="mx-auto grid w-full grid-cols-6 gap-0.5 px-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 sm:px-3 sm:pb-2">
          {navigationItems.map((item) => {
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "group flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2",
                  isActive
                    ? "bg-orange-50 text-orange-700"
                    : "text-stone-500 hover:bg-orange-50/70 hover:text-orange-700",
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-10 items-center justify-center rounded-full transition-colors",
                    isActive
                      ? "bg-orange-600 text-white shadow-sm shadow-orange-600/30"
                      : "text-stone-400 group-hover:text-orange-600",
                  )}
                >
                  <Icon
                    className="size-[18px]"
                    strokeWidth={isActive ? 2.4 : 2}
                    aria-hidden="true"
                  />
                </span>
                <span className="max-w-full text-[10px] leading-[1.35] font-semibold sm:text-xs">
                  {t(item.labelKey)}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
