"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import {
  dictionaries,
  type Language,
  type TranslationKey,
} from "@/lib/i18n";
import { updateLanguage } from "@/lib/settings/actions";

const STORAGE_KEY = "jalebi-point-language";

const listeners = new Set<() => void>();

// Keeps the switch instant even when storage is blocked, and lets another
// tab's change win on the next storage event.
let pendingLanguage: Language | null = null;

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) {
      pendingLanguage = null;
    }

    listener();
  };

  listeners.add(listener);
  window.addEventListener("storage", onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function readStoredLanguage(): Language | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === "en" || stored === "ur" ? stored : null;
  } catch {
    // Storage can be blocked; the settings table value still applies.
    return null;
  }
}

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

type TranslateValues = Record<string, string | number>;

type LanguageContextValue = {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: TranslationKey, values?: TranslateValues) => string;
};

const LanguageContext = createContext<LanguageContextValue>({
  language: "en",
  setLanguage: () => {},
  t: (key) => dictionaries.en[key],
});

export function LanguageProvider({
  initialLanguage,
  children,
}: {
  initialLanguage: Language;
  children: ReactNode;
}) {
  const getSnapshot = useCallback(
    () => pendingLanguage ?? readStoredLanguage() ?? initialLanguage,
    [initialLanguage],
  );
  const getServerSnapshot = useCallback(
    () => initialLanguage,
    [initialLanguage],
  );
  const language = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ur" ? "rtl" : "ltr";
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    pendingLanguage = next;

    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Offline or private mode: the in-memory choice still applies.
    }

    emitChange();

    void updateLanguage(next).catch(() => {
      // Not signed in, or the settings migration is not applied yet.
    });
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      t: (key, values) => {
        const text = dictionaries[language][key] ?? dictionaries.en[key];

        if (!values) {
          return text;
        }

        return Object.entries(values).reduce(
          (result, [name, value]) =>
            result.replaceAll(`{${name}}`, String(value)),
          text,
        );
      },
    }),
    [language, setLanguage],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  return useContext(LanguageContext);
}
