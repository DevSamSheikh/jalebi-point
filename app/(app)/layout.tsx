import { AppHeader } from "@/components/app-header";
import { ResponsiveNav } from "@/components/responsive-nav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col lg:flex-row">
      <a
        href="#main-content"
        className="sr-only rounded-xl bg-orange-700 px-4 py-3 font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60]"
      >
        Skip to content
      </a>

      {/* Desktop Side Nav / Mobile Bottom Nav */}
      <ResponsiveNav />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:ml-64">
        {/* Header - only visible on mobile/tablet */}
        <AppHeader />

        <main id="main-content" className="flex-1">
          <div className="mx-auto w-full max-w-7xl px-4 pt-6 pb-28 sm:px-6 sm:pt-8 sm:pb-32 lg:pt-10 lg:pb-8 lg:px-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
