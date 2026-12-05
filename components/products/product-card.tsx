"use client";

import { Loader2, Pencil, Trash2 } from "lucide-react";

import { useTranslation } from "@/components/language-provider";
import { useShopSettings } from "@/components/shop-settings-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatMoney } from "@/lib/orders/format";
import { productDisplayName } from "@/lib/products/format";
import type { Product } from "@/lib/supabase/database.types";

type ProductCardProps = {
  product: Product;
  isToggling: boolean;
  toggleDisabled: boolean;
  onEdit: (product: Product) => void;
  onDelete: (product: Product) => void;
  onToggle: (product: Product) => void;
};

export function ProductCard({
  product,
  isToggling,
  toggleDisabled,
  onEdit,
  onDelete,
  onToggle,
}: ProductCardProps) {
  const { language, t } = useTranslation();
  const { currencySymbol } = useShopSettings();
  const isActive = product.is_active;
  const displayName = productDisplayName(product, language);

  return (
    <Card
      className={`gap-0 border-0 p-0 ring-1 shadow-[0_20px_50px_-34px_rgba(124,45,18,0.45)] ${
        isActive
          ? "bg-white ring-orange-100"
          : "bg-stone-50/80 ring-stone-200"
      }`}
    >
      <CardContent className="flex h-full flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-extrabold tracking-tight text-stone-900">
              {displayName}
            </h2>
            <p
              className={`mt-1 text-base font-bold ${
                isActive ? "text-orange-700" : "text-stone-500"
              }`}
            >
              {formatMoney(product.price, currencySymbol)}{" "}
              {product.price_type === "kg"
                ? t("token.perKg")
                : t("token.perPlate")}
            </p>
          </div>

          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide uppercase ring-1 ${
              isActive
                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                : "bg-stone-100 text-stone-500 ring-stone-200"
            }`}
          >
            <span
              className={`size-1.5 rounded-full ${
                isActive ? "bg-emerald-500" : "bg-stone-400"
              }`}
              aria-hidden="true"
            />
            {isActive ? t("product.active") : t("product.inactive")}
          </span>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isActive}
          aria-label={t(
            isActive ? "product.deactivate" : "product.activate",
            { name: displayName },
          )}
          onClick={() => onToggle(product)}
          disabled={toggleDisabled}
          className="mt-5 flex min-h-11 w-full items-center gap-3 rounded-lg bg-orange-50/70 px-3 py-2 text-start ring-1 ring-orange-100 transition-colors hover:bg-orange-50 focus-visible:ring-2 focus-visible:ring-orange-500/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70"
        >
          <span
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
              isActive ? "bg-orange-600" : "bg-stone-300"
            }`}
            aria-hidden="true"
          >
            <span
              className={`block size-5 rounded-full bg-white shadow-sm ring-1 ring-black/5 transition-transform ${
                isActive
                  ? "translate-x-6 rtl:-translate-x-6"
                  : "translate-x-1 rtl:-translate-x-1"
              }`}
            />
          </span>

          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-stone-800">
              {isActive ? t("product.available") : t("product.notAvailable")}
            </span>
            <span className="block text-xs leading-5 text-stone-500">
              {isActive
                ? t("product.shownOnCounter")
                : t("product.hiddenFromOrders")}
            </span>
          </span>

          {isToggling ? (
            <Loader2
              className="size-4 shrink-0 animate-spin text-orange-700"
              aria-hidden="true"
            />
          ) : null}
        </button>

        <div className="mt-auto grid grid-cols-2 gap-2.5 pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => onEdit(product)}
            className="h-11 gap-2 rounded-lg border-orange-200 bg-white text-sm font-bold text-stone-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <Pencil className="size-4" aria-hidden="true" />
            {t("common.edit")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => onDelete(product)}
            className="h-11 gap-2 rounded-lg text-sm font-bold"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            {t("common.delete")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
