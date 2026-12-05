"use client";

import { SettingsClient } from "@/app/(app)/settings/settings-client";
import { defaultShopSettings } from "@/components/shop-settings-provider";
import { useLocalSettings } from "@/lib/db/hooks";

export function SettingsScreen() {
  const settings = useLocalSettings();
  const initialSettings = {
    shopName: settings?.shop_name ?? defaultShopSettings.shopName,
    currencySymbol:
      settings?.currency_symbol ?? defaultShopSettings.currencySymbol,
    tokenPrefix: settings?.token_prefix ?? defaultShopSettings.tokenPrefix,
    dayCutoffTime:
      settings?.day_cutoff_time ?? defaultShopSettings.dayCutoffTime,
  };

  // Remount once the cached row arrives so the form shows saved values.
  return (
    <SettingsClient
      key={`${initialSettings.shopName}|${initialSettings.currencySymbol}|${initialSettings.tokenPrefix}|${initialSettings.dayCutoffTime}`}
      initialSettings={initialSettings}
    />
  );
}
