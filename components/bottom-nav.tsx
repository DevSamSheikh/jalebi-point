"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";
import { navigationItems } from "@/lib/navigation";

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-orange-100 bg-white/95 shadow-[0_-12px_32px_-24px_rgba(124,45,18,0.45)] backdrop-blur-md sm:inset-x-auto sm:bottom-5 sm:left-1/2 sm:w-[min(680px,calc(100%-3rem))] sm:-translate-x-1/2 sm:rounded-2xl sm:border sm:shadow-[0_18px_50px_-20px_rgba(124,45,18,0.45)]"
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
  );
}
