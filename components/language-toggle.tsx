"use client";

import { Languages } from "lucide-react";

import { useTranslation } from "@/components/language-provider";
import { cn } from "@/lib/utils";
import type { Language } from "@/lib/i18n";

const OPTIONS: Language[] = ["en", "ur"];

export function LanguageToggle({ full = false }: { full?: boolean }) {
  const { language, setLanguage, t } = useTranslation();

  if (full) {
    return (
      <div
        role="group"
        aria-label={t("common.language")}
        className="flex w-full gap-1 rounded-2xl border border-orange-100 bg-orange-50/50 p-1 sm:w-auto"
      >
        {OPTIONS.map((option) => {
          const isActive = language === option;

          return (
            <button
              key={option}
              type="button"
              aria-pressed={isActive}
              onClick={() => setLanguage(option)}
              lang={option === "ur" ? "ur" : "en"}
              className={cn(
                "h-11 min-w-0 flex-1 rounded-xl px-4 text-sm font-bold transition-colors focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:outline-none sm:min-w-24 sm:flex-none",
                isActive
                  ? "bg-orange-600 text-white shadow-sm shadow-orange-600/25"
                  : "text-stone-600 hover:bg-white hover:text-orange-700",
              )}
            >
              {option === "en" ? t("common.english") : t("common.urdu")}
            </button>
          );
        })}
      </div>
    );
  }

  const nextLabel =
    language === "en" ? t("common.switchToUrdu") : t("common.switchToEnglish");

  return (
    <button
      type="button"
      onClick={() => setLanguage(language === "en" ? "ur" : "en")}
      aria-label={nextLabel}
      title={nextLabel}
      className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-orange-200 bg-white px-2.5 text-sm font-bold text-stone-700 shadow-sm transition-colors hover:bg-orange-50 hover:text-orange-700 focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:outline-none"
    >
      <Languages className="size-4 shrink-0" aria-hidden="true" />
      <span lang={language === "ur" ? "ur" : "en"}>
        {language === "en" ? "EN" : "اردو"}
      </span>
    </button>
  );
}
