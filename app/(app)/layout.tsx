import { AppHeader } from "@/components/app-header";
import { OfflineBanner } from "@/components/offline-banner";
import { ResponsiveNav } from "@/components/responsive-nav";
import {
  ShopSettingsProvider,
  defaultShopSettings,
} from "@/components/shop-settings-provider";
import { getSettings } from "@/lib/settings/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();
  const shopSettings = {
    shopName: settings?.shop_name?.trim() || defaultShopSettings.shopName,
    currencySymbol:
      settings?.currency_symbol?.trim() || defaultShopSettings.currencySymbol,
    tokenPrefix: settings?.token_prefix ?? defaultShopSettings.tokenPrefix,
  };

  return (
    <ShopSettingsProvider settings={shopSettings}>
      <div className="flex min-h-svh flex-col lg:flex-row">
        <a
          href="#main-content"
          className="sr-only rounded-xl bg-orange-700 px-4 py-3 font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-60"
        >
          Skip to content
        </a>

        {/* Desktop Side Nav / Mobile Bottom Nav */}
        <ResponsiveNav shopName={shopSettings.shopName} />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col lg:pt-20">
          {/* Header - only visible on mobile/tablet */}
          <AppHeader shopName={shopSettings.shopName} />

          <main id="main-content" className="flex-1">
            <div className="mx-auto w-full max-w-[1600px] px-4 pt-6 pb-28 sm:px-6 sm:pt-8 sm:pb-32 lg:pt-10 lg:pb-8 lg:px-8">
              <OfflineBanner />
              {children}
            </div>
          </main>
        </div>
      </div>
    </ShopSettingsProvider>
  );
}
