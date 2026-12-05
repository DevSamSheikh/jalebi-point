"use client";

import { useEffect, useMemo, type ReactNode } from "react";

import { AppHeader } from "@/components/app-header";
import { LanguageProvider } from "@/components/language-provider";
import { LocalDataProvider } from "@/components/local-data-provider";
import { ResponsiveNav } from "@/components/responsive-nav";
import { SkipLink } from "@/components/skip-link";
import { UpdateBanner } from "@/components/update-banner";
import { usePrintPrefs } from "@/lib/db/hooks";
import { SerwistProvider } from "@serwist/turbopack/react";
import {
  ShopSettingsProvider,
  defaultShopSettings,
} from "@/components/shop-settings-provider";
import { useLocalSettings } from "@/lib/db/hooks";

/**
 * Renders the app chrome from the local settings cache, so the shell never
 * waits on the network.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const settings = useLocalSettings();
  const printPrefs = usePrintPrefs();

  // Ask the browser to keep the local database and caches around.
  useEffect(() => {
    void navigator.storage?.persist?.().catch(() => {});
  }, []);

  const shopSettings = useMemo(
    () => ({
      shopName:
        settings?.shop_name?.trim() || defaultShopSettings.shopName,
      currencySymbol:
        settings?.currency_symbol?.trim() || defaultShopSettings.currencySymbol,
      tokenPrefix: settings?.token_prefix ?? defaultShopSettings.tokenPrefix,
      dayCutoffTime:
        settings?.day_cutoff_time ?? defaultShopSettings.dayCutoffTime,
    }),
    [settings],
  );

  return (
    <LocalDataProvider>
      {/* Registered only inside the signed-in app so the precache never
          stores the login page under the protected routes. */}
      <SerwistProvider swUrl="/serwist/sw.js" reloadOnOnline={false}>
        <LanguageProvider
          initialLanguage={settings?.language === "ur" ? "ur" : "en"}
        >
          <ShopSettingsProvider settings={shopSettings}>
            <div className="flex min-h-svh flex-col lg:flex-row">
              <SkipLink />

              <ResponsiveNav shopName={shopSettings.shopName} />

              <div className="flex flex-1 flex-col lg:pt-20">
                <AppHeader shopName={shopSettings.shopName} />

                <main id="main-content" className="flex-1">
                  <div className="mx-auto w-full max-w-[1600px] px-4 pt-6 pb-28 sm:px-6 sm:pt-8 sm:pb-32 lg:px-8 lg:pt-10 lg:pb-8">
                    {children}
                  </div>
                </main>
              </div>
            </div>
            <UpdateBanner />
            {/* @page cannot read the data attribute, so the paper size is
                injected here from the device print preference. */}
            <style>{`@media print { @page { size: ${printPrefs.paperWidth} auto; margin: 0; } }`}</style>
          </ShopSettingsProvider>
        </LanguageProvider>
      </SerwistProvider>
    </LocalDataProvider>
  );
}
