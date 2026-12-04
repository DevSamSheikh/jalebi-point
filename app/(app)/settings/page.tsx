import type { Metadata } from "next";

import { SettingsClient } from "@/app/(app)/settings/settings-client";
import { defaultShopSettings } from "@/components/shop-settings-provider";
import { getSettings } from "@/lib/settings/actions";

export const metadata: Metadata = {
  title: "Settings",
};


export default async function SettingsPage() {
  const settings = await getSettings();

  return (
    <SettingsClient
      initialSettings={{
        shopName: settings?.shop_name ?? defaultShopSettings.shopName,
        currencySymbol:
          settings?.currency_symbol ?? defaultShopSettings.currencySymbol,
        tokenPrefix: settings?.token_prefix ?? defaultShopSettings.tokenPrefix,
      }}
    />
  );
}
