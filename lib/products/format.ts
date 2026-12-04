import type { PriceType } from "@/lib/supabase/database.types";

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
