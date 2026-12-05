"use client";

import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";

import { useSerwist } from "@serwist/turbopack/react";

import { useTranslation } from "@/components/language-provider";

/**
 * Shows a small banner when a new service worker is waiting, instead of
 * reloading in the middle of whatever the user is doing. Tapping it tells
 * the worker to skip waiting; the page reloads once it takes over.
 */
export function UpdateBanner() {
  const { t } = useTranslation();
  const { serwist } = useSerwist();
  const [waiting, setWaiting] = useState(false);
  const updateAccepted = useRef(false);

  useEffect(() => {
    if (!serwist) {
      return;
    }

    const onWaiting = () => setWaiting(true);
    const onControlling = () => {
      // Only reload for a user-approved update; the first install must not
      // interrupt the page.
      if (updateAccepted.current) {
        window.location.reload();
      }
    };

    serwist.addEventListener("waiting", onWaiting);
    serwist.addEventListener("controlling", onControlling);

    return () => {
      serwist.removeEventListener("waiting", onWaiting);
      serwist.removeEventListener("controlling", onControlling);
    };
  }, [serwist]);

  if (!waiting) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => {
        updateAccepted.current = true;
        serwist?.messageSkipWaiting();
      }}
      className="fixed inset-x-0 bottom-20 z-50 mx-auto flex h-11 w-fit max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full border border-orange-200 bg-orange-600 px-4 text-sm font-bold text-white shadow-lg shadow-orange-900/30 transition hover:bg-orange-700 sm:bottom-6"
    >
      <RefreshCw className="size-4" aria-hidden="true" />
      {t("update.available")}
    </button>
  );
}
