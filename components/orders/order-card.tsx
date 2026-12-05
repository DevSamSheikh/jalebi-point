"use client";

import { Check, ChevronRight, Clock, Loader2, ShoppingBag, UtensilsCrossed, X } from "lucide-react";

import { useTranslation } from "@/components/language-provider";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import {
  formatTokenNumber,
  useShopSettings,
} from "@/components/shop-settings-provider";
import { Button } from "@/components/ui/button";
import {
  formatMoney,
  formatOrderItemQuantity,
  formatOrderTime,
} from "@/lib/orders/format";
import type { Order, OrderItem } from "@/lib/supabase/database.types";

type OrderCardProps = {
  order: Order;
  items: OrderItem[];
  isUpdating: boolean;
  actionsDisabled: boolean;
  notSynced?: boolean;
  onOpenReceipt: (order: Order) => void;
  onMarkServed: (order: Order) => void;
  onCancel: (order: Order) => void;
};

export function OrderCard({
  order,
  items,
  isUpdating,
  actionsDisabled,
  notSynced = false,
  onOpenReceipt,
  onMarkServed,
  onCancel,
}: OrderCardProps) {
  const { t } = useTranslation();
  const { currencySymbol, tokenPrefix } = useShopSettings();
  const isPending = order.status === "pending";
  const hasMoreItems = items.length > 5;
  const visibleItems = hasMoreItems ? items.slice(0, 4) : items;
  const hiddenItemCount = items.length - visibleItems.length;

  return (
    <article className="flex h-full flex-col rounded-xl border border-stone-200 bg-white p-4 shadow-[0_20px_50px_-36px_rgba(124,45,18,0.4)] sm:p-5">
      <button
        type="button"
        onClick={() => onOpenReceipt(order)}
        aria-label={t("order.viewReceipt", {
          token: formatTokenNumber(
            tokenPrefix,
            order.token_number,
            order.device_code,
          ),
        })}
        className="group/order -m-2 flex flex-1 flex-col rounded-xl p-2 text-start transition-colors hover:bg-orange-50/40 focus-visible:ring-2 focus-visible:ring-orange-500/40 focus-visible:outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold tracking-[0.18em] text-stone-500 uppercase">
              {t("order.token")}
            </p>
            <p className="mt-1 font-serif text-[2.5rem] leading-none font-bold tracking-tight text-stone-900">
              {formatTokenNumber(
                tokenPrefix,
                order.token_number,
                order.device_code,
              )}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            {notSynced ? (
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold tracking-[0.08em] text-amber-800 uppercase">
                {t("sync.waiting")}
              </span>
            ) : null}
            {order.token_conflict ? (
              <span className="rounded-full bg-red-100 px-2.5 py-1 text-[10px] font-bold tracking-[0.08em] text-red-700 uppercase">
                {t("order.tokenConflict")}
              </span>
            ) : null}
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-1 text-[10px] font-bold tracking-[0.08em] text-orange-700 uppercase">
                {order.order_type === "dine-in" ? (
                  <>
                    <UtensilsCrossed className="size-3" aria-hidden="true" />
                    {t("order.dineIn")}
                  </>
                ) : (
                  <>
                    <ShoppingBag className="size-3" aria-hidden="true" />
                    {t("order.takeaway")}
                  </>
                )}
              </span>
              <OrderStatusBadge status={order.status} />
            </div>
          </div>
        </div>

        <div className="my-4 border-t border-dashed border-stone-200" />

        <ul className="space-y-2.5">
          {visibleItems.map((item) => (
            <li
              key={item.id}
              className="flex items-baseline justify-between gap-3"
            >
              <span className="min-w-0 truncate text-base">
                <span className="me-1.5 font-bold text-orange-600">
                  <bdi>
                    {formatOrderItemQuantity(item.quantity, item.price_type)}
                  </bdi>
                </span>
                <bdi className="font-semibold text-stone-800">
                  {item.product_name}
                </bdi>
              </span>
              <span className="shrink-0 text-base font-medium text-stone-500 tabular-nums">
                {formatMoney(item.line_total, currencySymbol)}
              </span>
            </li>
          ))}

          {hasMoreItems ? (
            <li className="flex items-center justify-between gap-3 border-t border-dashed border-stone-200 pt-2.5 text-sm font-bold text-orange-700">
              <span>
                {t(
                  hiddenItemCount === 1
                    ? "order.moreOne"
                    : "order.moreMany",
                  { count: hiddenItemCount },
                )}
              </span>
              <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-stone-500">
                {t("order.viewAll")}
                <ChevronRight
                  className="size-3.5 rtl:-scale-x-100"
                  aria-hidden="true"
                />
              </span>
            </li>
          ) : null}
        </ul>

        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-500">
            <Clock className="size-4" aria-hidden="true" />
            <bdi>{formatOrderTime(order.created_at)}</bdi>
          </span>
          <span className="text-2xl font-extrabold tracking-tight text-stone-900 tabular-nums">
            {formatMoney(order.total_amount, currencySymbol)}
          </span>
        </div>
      </button>

      {isPending ? (
        <div className="mt-4 grid grid-cols-[1.6fr_1fr] gap-2.5">
          <Button
            type="button"
            onClick={() => onMarkServed(order)}
            disabled={actionsDisabled}
            className="h-12 gap-2 rounded-lg bg-orange-600 px-4 text-sm font-bold text-white shadow-lg shadow-orange-600/20 hover:bg-orange-700"
          >
            {isUpdating ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="size-4" aria-hidden="true" />
            )}
            {t("order.markServed")}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => onCancel(order)}
            disabled={actionsDisabled}
            className="h-12 gap-1.5 rounded-lg border-stone-200 bg-white px-3 text-sm font-bold text-red-600 hover:bg-red-50 hover:text-red-700"
          >
            <X className="size-4" aria-hidden="true" />
            {t("common.cancel")}
          </Button>
        </div>
      ) : null}
    </article>
  );
}
