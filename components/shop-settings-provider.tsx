"use client";

import { createContext, useContext, type ReactNode } from "react";

export type ShopSettingsValues = {
  shopName: string;
  currencySymbol: string;
  tokenPrefix: string;
  /** Business-day cutoff "HH:MM" (Asia/Karachi), e.g. "04:00". */
  dayCutoffTime: string;
};

export const defaultShopSettings: ShopSettingsValues = {
  shopName: "Jalebi Point",
  currencySymbol: "Rs",
  tokenPrefix: "T-",
  dayCutoffTime: "04:00",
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
 * Token label shown on cards and receipts, for example "T-12". When the order
 * carries a device code it goes between the prefix and the number, like
 * "T-A12" for device code A.
 */
export function formatTokenNumber(
  tokenPrefix: string,
  tokenNumber: number,
  deviceCode?: string | null,
) {
  return deviceCode
    ? `${tokenPrefix}${deviceCode}${tokenNumber}`
    : `${tokenPrefix}${tokenNumber}`;
}
