"use client";

import {
  AlertCircle,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Ticket,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";

import { useTranslation } from "@/components/language-provider";
import { useShopSettings } from "@/components/shop-settings-provider";
import { productDisplayName } from "@/lib/products/format";

import {
  formatMoney,
  formatQty,
  lineTotal,
  STEP,
  totalItemCount,
  type TokenLine,
} from "./cart-utils";

export type OrderType = "dine-in" | "takeaway";

type Props = {
  items: TokenLine[];
  total: number;
  busy: boolean;
  error?: string | null;
  offline?: boolean;
  inSheet?: boolean; // leaves room for the sheet's close button
  orderType: OrderType;
  onOrderTypeChange: (orderType: OrderType) => void;
  onStep: (id: TokenLine["id"], dir: 1 | -1) => void;
  onEdit: (id: TokenLine["id"]) => void;
  onClear: () => void;
  onGenerate: () => void;
};

export function OrderPanel({
  items,
  total,
  busy,
  error,
  offline,
  inSheet,
  orderType,
  onOrderTypeChange,
  onStep,
  onEdit,
  onClear,
  onGenerate,
}: Props) {
  const { language, t } = useTranslation();
  const { currencySymbol } = useShopSettings();
  const empty = items.length === 0;
  const itemCount = totalItemCount(items);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={`flex shrink-0 items-center justify-between gap-2 pb-1.5 pt-4 ps-5 ${inSheet ? "pe-14" : "pe-5"}`}>
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight text-stone-900">
            {t("order.title")}
          </h2>
          <p className="text-xs text-stone-500">
            {empty
              ? t("order.emptyCount")
              : t(
                  itemCount > 1
                    ? "order.itemCountMany"
                    : "order.itemCountOne",
                  { count: itemCount },
                )}
          </p>
        </div>
        {!empty && (
          <button
            onClick={onClear}
            className="min-h-11 shrink-0 rounded-lg px-3 text-sm font-semibold text-red-600 hover:bg-red-50"
          >
            {t("order.clear")}
          </button>
        )}
      </div>

      <div className="shrink-0 px-5 pb-2">
        <div
          role="group"
          aria-label={t("order.orderType")}
          className="grid grid-cols-2 gap-1 rounded-lg border border-orange-100 bg-orange-50/60 p-1"
        >
          <button
            type="button"
            aria-pressed={orderType === "dine-in"}
            onClick={() => onOrderTypeChange("dine-in")}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-bold transition-colors ${
              orderType === "dine-in"
                ? "bg-white text-orange-700 shadow-sm"
                : "text-stone-500 hover:text-orange-700"
            }`}
          >
            <UtensilsCrossed className="size-4" aria-hidden="true" />
            {t("order.dineIn")}
          </button>
          <button
            type="button"
            aria-pressed={orderType === "takeaway"}
            onClick={() => onOrderTypeChange("takeaway")}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-bold transition-colors ${
              orderType === "takeaway"
                ? "bg-white text-orange-700 shadow-sm"
                : "text-stone-500 hover:text-orange-700"
            }`}
          >
            <ShoppingBag className="size-4" aria-hidden="true" />
            {t("order.takeaway")}
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
        {empty ? (
          <div className="grid place-items-center gap-2 py-8 text-center text-stone-500">
            <ShoppingBag className="size-9 text-orange-300" />
            <p className="font-medium text-stone-700">{t("order.noItems")}</p>
            <p className="text-sm">{t("order.noItemsHint")}</p>
          </div>
        ) : (
          <ul className="divide-y divide-orange-100">
            {items.map((line) => {
              const { product, mode, quantity } = line;
              const step = mode === "plate" ? STEP[product.price_type] : 1;
              return (
                <li key={line.id} className="flex items-center gap-3 py-2">
                  <button
                    onClick={() => onEdit(line.id)}
                    className="min-w-0 flex-1 rounded-lg py-1 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                  >
                    <p className="truncate text-sm font-semibold">
                      {productDisplayName(product, language)}
                    </p>
                    <p className="truncate text-xs text-stone-500">
                      {mode === "plate"
                        ? t("order.tapToEdit")
                        : `${formatQty(line, currencySymbol)} · ${t("order.tapToEdit")}`}
                    </p>
                    <p className="mt-1 text-sm font-bold text-stone-900 tabular-nums">
                      {formatMoney(lineTotal(line), currencySymbol)}
                    </p>
                  </button>
                  <div className="flex shrink-0 items-center gap-1 rounded-full border border-orange-200 bg-orange-50/60 p-1">
                    <button
                      onClick={() => onStep(line.id, -1)}
                      aria-label={
                        quantity <= step
                          ? t("order.remove", {
                              name: productDisplayName(product, language),
                            })
                          : t("order.decrease", {
                              name: productDisplayName(product, language),
                            })
                      }
                      className="grid size-11 place-items-center rounded-full bg-white text-stone-700 shadow-sm hover:bg-orange-100"
                    >
                      {quantity <= step ? (
                        <Trash2 className="size-4 text-red-600" />
                      ) : (
                        <Minus className="size-4" />
                      )}
                    </button>
                    <span className="w-7 text-center text-xs font-bold text-stone-900 tabular-nums">
                      {quantity}
                    </span>
                    <button
                      onClick={() => onStep(line.id, 1)}
                      aria-label={t("order.increase", {
                        name: productDisplayName(product, language),
                      })}
                      className="grid size-11 place-items-center rounded-full bg-white text-orange-700 shadow-sm hover:bg-orange-100"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="shrink-0 border-t border-orange-100 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="mb-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm leading-6 text-red-800"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        <div className="mb-3 flex items-baseline justify-between">
          <span className="text-stone-500">{t("order.total")}</span>
          <span className="text-2xl font-extrabold tracking-tight text-stone-900">
            {formatMoney(total, currencySymbol)}
          </span>
        </div>
        <button
          onClick={onGenerate}
          disabled={empty || busy || offline}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-orange-600 px-4 font-semibold text-white shadow-lg shadow-orange-600/20 transition hover:bg-orange-700 disabled:bg-stone-200 disabled:text-stone-400 disabled:shadow-none"
        >
          {busy ? (
            <>
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
              {t("order.saving")}
            </>
          ) : (
            <>
              <Ticket className="size-5" />
              {offline ? t("order.offline") : t("order.payment")}
            </>
          )}
        </button>
        {offline && !empty ? (
          <p className="mt-2 text-center text-xs font-semibold text-red-700">
            {t("order.reconnect")}
          </p>
        ) : null}
      </div>
    </div>
  );
}
