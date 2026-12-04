import { en, type TranslationKey } from "./en";
import { ur } from "./ur";

export type Language = "en" | "ur";

export const dictionaries: Record<Language, Record<TranslationKey, string>> = {
  en,
  ur,
};

export type { TranslationKey };
