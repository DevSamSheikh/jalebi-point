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
import { useFailedSyncCount, usePendingSyncCount } from "@/lib/db/hooks";
import { createClient } from "@/lib/supabase/client";
import {
  retryFailedSyncs,
  subscribeToRealtime,
  syncNow,
} from "@/lib/db/sync";

type LocalDataContextValue = {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  failedCount: number;
  lastSyncedAt: Date | null;
  sync: () => void;
  retrySync: () => void;
};

const LocalDataContext = createContext<LocalDataContextValue>({
  isOnline: true,
  isSyncing: false,
  pendingCount: 0,
  failedCount: 0,
  lastSyncedAt: null,
  sync: () => {},
  retrySync: () => {},
});

const SYNC_INTERVAL_MS = 30 * 1000;

/**
 * Loads the local cache from Supabase, applies realtime changes, and exposes
 * the sync state used by the top-bar indicator.
 */
export function LocalDataProvider({ children }: { children: ReactNode }) {
  const isOnline = useOnlineStatus();
  const pendingCount = usePendingSyncCount();
  const failedCount = useFailedSyncCount();
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const mounted = useRef(true);

  const sync = useCallback(() => {
    // navigator.onLine is read live so the online event never sees stale state.
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return;
    }

    setIsSyncing(true);

    void syncNow().finally(() => {
      if (mounted.current) {
        setIsSyncing(false);
        setLastSyncedAt(new Date());
      }
    });
  }, []);

  const retrySync = useCallback(() => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return;
    }

    setIsSyncing(true);

    void retryFailedSyncs().finally(() => {
      if (mounted.current) {
        setIsSyncing(false);
        setLastSyncedAt(new Date());
      }
    });
  }, []);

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
    }, SYNC_INTERVAL_MS);

    const onVisible = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        sync();
      }
    };

    const onOnline = () => {
      if (navigator.onLine) {
        // Pick up a fresh session token as soon as the network is back; the
        // stored refresh token is reused so the cashier never re-logs in.
        void createClient()
          .auth.refreshSession()
          .catch(() => {});
        sync();
      }
    };

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);

    return () => {
      unsubscribe();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [sync]);

  const value = useMemo<LocalDataContextValue>(
    () => ({
      isOnline,
      isSyncing,
      pendingCount,
      failedCount,
      lastSyncedAt,
      sync,
      retrySync,
    }),
    [
      isOnline,
      isSyncing,
      pendingCount,
      failedCount,
      lastSyncedAt,
      sync,
      retrySync,
    ],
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
