"use client";

import { AlertTriangle, CloudOff, Loader2, RefreshCw, Wifi } from "lucide-react";

import { useTranslation } from "@/components/language-provider";
import { useLocalDataStatus } from "@/components/local-data-provider";
import { useFailedSyncItems } from "@/lib/db/hooks";

/**
 * Small Online/Offline pill with the number of rows waiting to sync, plus a
 * warning with a Retry button when pushes keep failing.
 */
export function SyncStatusIndicator() {
  const { t } = useTranslation();
  const {
    isOnline,
    isSyncing,
    pendingCount,
    failedCount,
    lastSyncedAt,
    sync,
    retrySync,
  } = useLocalDataStatus();
  const failedItems = useFailedSyncItems();
  const firstError = failedItems.find((item) => item.error_message)
    ?.error_message;

  const pendingLabel = t(
    pendingCount === 1 ? "sync.pendingOne" : "sync.pendingMany",
    { count: pendingCount },
  );
  const statusLabel = isOnline ? t("sync.online") : t("sync.offline");

  return (
    <>
      <button
        type="button"
        onClick={sync}
        disabled={!isOnline}
        aria-label={`${statusLabel}. ${pendingLabel}`}
        title={
          isOnline && lastSyncedAt
            ? t("sync.lastSynced", {
                time: lastSyncedAt.toLocaleTimeString("en-PK", {
                  hour: "numeric",
                  minute: "2-digit",
                }),
              })
            : statusLabel
        }
        className="flex h-9 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2.5 text-[11px] font-bold text-stone-600 transition-colors hover:border-orange-200 hover:bg-orange-50 disabled:cursor-default disabled:hover:border-stone-200 disabled:hover:bg-white"
      >
        {isSyncing && isOnline ? (
          <Loader2 className="size-3.5 animate-spin text-orange-600" aria-hidden="true" />
        ) : isOnline ? (
          <Wifi className="size-3.5 text-emerald-600" aria-hidden="true" />
        ) : (
          <CloudOff className="size-3.5 text-red-600" aria-hidden="true" />
        )}

        <span className="whitespace-nowrap">{statusLabel}</span>

        {pendingCount > 0 ? (
          <span className="flex items-center gap-0.5 rounded-full bg-orange-100 px-1.5 py-0.5 text-[10px] font-extrabold text-orange-700 tabular-nums">
            <RefreshCw className="size-2.5" aria-hidden="true" />
            {pendingCount}
          </span>
        ) : null}
      </button>

      {failedCount > 0 ? (
        <button
          type="button"
          onClick={retrySync}
          disabled={!isOnline || isSyncing}
          title={firstError ?? t("sync.failed")}
          aria-label={firstError ?? t("sync.failed")}
          className="flex h-9 items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 text-[11px] font-bold text-red-700 transition-colors hover:bg-red-100 disabled:cursor-default disabled:opacity-60"
        >
          <AlertTriangle className="size-3.5" aria-hidden="true" />
          <span className="whitespace-nowrap">{t("sync.retry")}</span>
        </button>
      ) : null}
    </>
  );
}
