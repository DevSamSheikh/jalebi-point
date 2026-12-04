import type { Language } from "@/lib/i18n";
import type { PriceType, Product } from "@/lib/supabase/database.types";

const priceFormatter = new Intl.NumberFormat("en-PK", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
  useGrouping: false,
});

export function formatProductPrice(
  price: number,
  priceType: PriceType,
  currencySymbol: string = "Rs",
) {
  const unit = priceType === "kg" ? "Kg" : "Plate";

  return `${currencySymbol} ${priceFormatter.format(price)} / ${unit}`;
}

export function formatPriceType(priceType: PriceType) {
  return priceType === "kg" ? "Per Kg" : "Per Plate";
}

/**
 * The name to show at the counter: the Urdu name in Urdu mode when it is set,
 * otherwise the English name.
 */
export function productDisplayName(
  product: Pick<Product, "name" | "name_ur">,
  language: Language,
) {
  const urduName = product.name_ur?.trim();

  return language === "ur" && urduName ? urduName : product.name;
}
