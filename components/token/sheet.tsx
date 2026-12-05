"use client";

import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";

import { useTranslation } from "@/components/language-provider";

function SheetDialog({
  onClose,
  label,
  children,
}: {
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setShown(true));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center md:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-stone-900/40 transition-opacity duration-200 ${
          shown ? "opacity-100" : "opacity-0"
        }`}
      />
      <div
        className={`relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-xl bg-white shadow-2xl transition duration-200 ease-out md:max-w-md md:rounded-xl ${
          shown
            ? "translate-y-0 opacity-100 md:scale-100"
            : "translate-y-full opacity-0 md:translate-y-0 md:scale-95"
        }`}
      >
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-stone-200 md:hidden" />
        <button
          onClick={onClose}
          aria-label={t("common.close")}
          className="absolute inset-e-2 top-2 grid size-11 place-items-center rounded-full text-stone-500 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
        >
          <X className="size-5" />
        </button>
        {children}
      </div>
    </div>
  );
}

/** Bottom sheet on mobile, centered dialog from md up. Pass a stable onClose (useCallback). */
export function Sheet({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <SheetDialog onClose={onClose} label={label}>
      {children}
    </SheetDialog>
  );
}
