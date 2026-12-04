"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";
import { navigationItems } from "@/lib/navigation";
import { LogoutButton } from "@/components/logout-button";

export function ResponsiveNav() {
  const pathname = usePathname();

  return (
    <>
      {/* Desktop Side Navigation */}
      <nav
        aria-label="Main navigation"
        className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-50 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-orange-100 lg:bg-white lg:shadow-[4_0_32px_-16px_rgba(124,45,18,0.15)]"
      >
        <div className="flex h-full flex-col">
          <div className="flex h-20 items-center gap-3 border-b border-orange-100 px-6">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-orange-600 text-white shadow-lg shadow-orange-600/20">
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
                Jalebi Point
              </span>
              <span className="block text-xs font-medium text-stone-500">
                Shop manager
              </span>
            </div>
          </div>

          <div className="flex-1 space-y-1 px-3 py-4">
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
                    "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2",
                    isActive
                      ? "bg-orange-50 text-orange-700"
                      : "text-stone-600 hover:bg-orange-50/70 hover:text-orange-700",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors",
                      isActive
                        ? "bg-orange-600 text-white shadow-sm shadow-orange-600/30"
                        : "text-stone-400 group-hover:text-orange-600",
                    )}
                  >
                    <Icon
                      className="size-5"
                      strokeWidth={isActive ? 2.4 : 2}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>

          <div className="border-t border-orange-100 px-6 py-4">
            <div className="flex items-center gap-3 rounded-xl bg-orange-50 px-3 py-2.5">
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
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-stone-900">
                  Owner
                </p>
                <p className="truncate text-xs font-medium text-stone-500">
                  Admin account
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
        className="lg:hidden fixed inset-x-0 bottom-0 z-50 border-t border-orange-100 bg-white/95 shadow-[0_-12px_32px_-24px_rgba(124,45,18,0.45)] backdrop-blur-md sm:inset-x-auto sm:bottom-5 sm:left-1/2 sm:w-[min(680px,calc(100%-3rem))] sm:-translate-x-1/2 sm:rounded-2xl sm:border sm:shadow-[0_18px_50px_-20px_rgba(124,45,18,0.45)]"
      >
        <div className="mx-auto grid w-full grid-cols-5 gap-1 px-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 sm:px-3 sm:pb-2">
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
                  "group flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2",
                  isActive
                    ? "bg-orange-50 text-orange-700"
                    : "text-stone-500 hover:bg-orange-50/70 hover:text-orange-700",
                )}
              >
                <span
                  className={cn(
                    "flex h-8 w-12 items-center justify-center rounded-full transition-colors",
                    isActive
                      ? "bg-orange-600 text-white shadow-sm shadow-orange-600/30"
                      : "text-stone-400 group-hover:text-orange-600",
                  )}
                >
                  <Icon
                    className="size-5"
                    strokeWidth={isActive ? 2.4 : 2}
                    aria-hidden="true"
                  />
                </span>
                <span className="max-w-full text-[10px] leading-[1.15] font-semibold sm:text-xs">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
