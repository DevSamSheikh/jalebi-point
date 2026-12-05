"use client";

import { createContext, useContext, type ReactNode } from "react";

export type ShopSettingsValues = {
  shopName: string;
  currencySymbol: string;
  tokenPrefix: string;
};

export const defaultShopSettings: ShopSettingsValues = {
  shopName: "Jalebi Point",
  currencySymbol: "Rs",
  tokenPrefix: "T-",
};

const ShopSettingsContext = createContext<ShopSettingsValues>(
  defaultShopSettings,
);

type ShopSettingsProviderProps = {
  settings: ShopSettingsValues;
  children: ReactNode;
};

export function ShopSettingsProvider({
  settings,
  children,
}: ShopSettingsProviderProps) {
  return (
    <ShopSettingsContext.Provider value={settings}>
      {children}
    </ShopSettingsContext.Provider>
  );
}

export function useShopSettings() {
  return useContext(ShopSettingsContext);
}

/**
 * Token label shown on cards and receipts, for example "J-12". When the order
 * carries a device code it is shown before the number instead, like "A-12".
 */
export function formatTokenNumber(
  tokenPrefix: string,
  tokenNumber: number,
  deviceCode?: string | null,
) {
  return deviceCode
    ? `${deviceCode}-${tokenNumber}`
    : `${tokenPrefix}${tokenNumber}`;
}
