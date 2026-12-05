"use client";

import { useLiveQuery } from "dexie-react-hooks";

import { SettingsClient } from "@/app/(app)/settings/settings-client";
import { useLocalDataStatus } from "@/components/local-data-provider";
import { LocalLoading } from "@/components/local-loading";
import { defaultShopSettings } from "@/components/shop-settings-provider";
import { db } from "@/lib/db/local-db";

export function SettingsScreen() {
  // null marks "loaded, no cached row" so the form can render defaults.
  const settings = useLiveQuery(
    () => db.settings.get(1).then((row) => row ?? null),
    [],
  );
  const { isOnline, lastSyncedAt } = useLocalDataStatus();

  // On a fresh install the settings row only arrives with the first sync.
  // Wait for it (or for the first sync attempt when offline) so the form
  // mounts once with final values and never remounts mid-edit.
  const settled =
    settings !== undefined &&
    (settings !== null || !isOnline || lastSyncedAt !== null);

  if (!settled) {
    return <LocalLoading />;
  }

  const initialSettings = {
    shopName: settings?.shop_name ?? defaultShopSettings.shopName,
    currencySymbol:
      settings?.currency_symbol ?? defaultShopSettings.currencySymbol,
    tokenPrefix: settings?.token_prefix ?? defaultShopSettings.tokenPrefix,
    dayCutoffTime:
      settings?.day_cutoff_time ?? defaultShopSettings.dayCutoffTime,
  };

  // Remount only when the cached row first arrives after an empty load so
  // the form shows saved values; value updates must not wipe unsaved input.
  return (
    <SettingsClient
      key={settings ? "ready" : "empty"}
      initialSettings={initialSettings}
    />
  );
}
