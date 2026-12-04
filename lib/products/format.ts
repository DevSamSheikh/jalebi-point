import type { PriceType } from "@/lib/supabase/database.types";

const priceFormatter = new Intl.NumberFormat("en-PK", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
  useGrouping: false,
});

export function formatProductPrice(price: number, priceType: PriceType) {
  const unit = priceType === "kg" ? "Kg" : "Plate";

  return `Rs ${priceFormatter.format(price)} / ${unit}`;
}

export function formatPriceType(priceType: PriceType) {
  return priceType === "kg" ? "Per Kg" : "Per Plate";
}
