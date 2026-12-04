"use client";

import { useTranslation } from "@/components/language-provider";
import type { OrderStatus } from "@/lib/supabase/database.types";
import type { TranslationKey } from "@/lib/i18n";

const statusStyles: Record<
  OrderStatus,
  { labelKey: TranslationKey; className: string }
> = {
  pending: {
    labelKey: "order.statusPending",
    className: "bg-amber-100 text-amber-800",
  },
  served: {
    labelKey: "order.statusServed",
    className: "bg-emerald-100 text-emerald-700",
  },
  cancelled: {
    labelKey: "order.statusCancelled",
    className: "bg-red-100 text-red-700",
  },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useTranslation();
  const config = statusStyles[status];

  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold tracking-[0.12em] uppercase ${config.className}`}
    >
      {t(config.labelKey)}
    </span>
  );
}
