"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useOnlineStatus } from "@/components/offline-banner";
import { usePendingSyncCount } from "@/lib/db/hooks";
import { subscribeToRealtime, syncNow } from "@/lib/db/sync";

type LocalDataContextValue = {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  lastSyncedAt: Date | null;
  sync: () => void;
};

const LocalDataContext = createContext<LocalDataContextValue>({
  isOnline: true,
  isSyncing: false,
  pendingCount: 0,
  lastSyncedAt: null,
  sync: () => {},
});

const REFRESH_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Loads the local cache from Supabase, applies realtime changes, and exposes
 * the sync state used by the top-bar indicator.
 */
export function LocalDataProvider({ children }: { children: ReactNode }) {
  const isOnline = useOnlineStatus();
  const pendingCount = usePendingSyncCount();
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const mounted = useRef(true);

  const sync = useCallback(() => {
    if (!isOnline) {
      return;
    }

    setIsSyncing(true);

    void syncNow().finally(() => {
      if (mounted.current) {
        setIsSyncing(false);
        setLastSyncedAt(new Date());
      }
    });
  }, [isOnline]);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isOnline) {
      return;
    }

    // Deferred so the first paint is not blocked by the sync state update.
    const timer = window.setTimeout(sync, 0);

    return () => window.clearTimeout(timer);
  }, [isOnline, sync]);

  useEffect(() => {
    const unsubscribe = subscribeToRealtime();
    const interval = window.setInterval(() => {
      if (navigator.onLine) {
        sync();
      }
    }, REFRESH_INTERVAL_MS);

    const onVisible = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        sync();
      }
    };

    document.addEventListener("visibilitychange", onVisible);

    return () => {
      unsubscribe();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [sync]);

  const value = useMemo<LocalDataContextValue>(
    () => ({ isOnline, isSyncing, pendingCount, lastSyncedAt, sync }),
    [isOnline, isSyncing, pendingCount, lastSyncedAt, sync],
  );

  return (
    <LocalDataContext.Provider value={value}>
      {children}
    </LocalDataContext.Provider>
  );
}

export function useLocalDataStatus() {
  return useContext(LocalDataContext);
}
