"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine);

    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);

    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return isOnline;
}

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="assertive"
      className="mb-4 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 font-semibold text-red-800 shadow-[0_16px_40px_-32px_rgba(127,29,29,0.45)]"
    >
      <WifiOff className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <span>
        No internet connection. Reconnect to generate tokens or update orders.
      </span>
    </div>
  );
}
