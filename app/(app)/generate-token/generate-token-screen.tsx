"use client";

import { GenerateTokenClient } from "@/app/(app)/generate-token/generate-token-client";
import { LocalLoading } from "@/components/local-loading";
import { defaultShopSettings } from "@/components/shop-settings-provider";
import { useLocalProducts, useLocalSettings } from "@/lib/db/hooks";

export function GenerateTokenScreen() {
  const products = useLocalProducts();
  const settings = useLocalSettings();

  if (!products) {
    return <LocalLoading />;
  }

  return (
    <GenerateTokenClient
      products={products}
      tokenPrefix={settings?.token_prefix ?? defaultShopSettings.tokenPrefix}
      shopName={
        settings?.shop_name?.trim() || defaultShopSettings.shopName
      }
      loadError={null}
    />
  );
}
