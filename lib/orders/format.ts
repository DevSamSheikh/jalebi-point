import type { PriceType } from "@/lib/supabase/database.types";

const moneyFormatter = new Intl.NumberFormat("en-PK", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
  useGrouping: false,
});

const weightFormatter = new Intl.NumberFormat("en-PK", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 3,
  useGrouping: false,
});

export function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round3(value: number) {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

export function formatMoney(amount: number) {
  return `Rs ${moneyFormatter.format(round2(amount))}`;
}

/** Show small weights in grams, for example 0.083 kg becomes "83 g". */
export function formatWeight(kilograms: number) {
  const grams = Math.round(kilograms * 1000);

  if (grams < 1000) {
    return `${grams} g`;
  }

  return `${weightFormatter.format(round3(kilograms))} Kg`;
}

export function formatQuantity(quantity: number, priceType: PriceType) {
  if (priceType === "plate") {
    return `${quantity} ${quantity === 1 ? "plate" : "plates"}`;
  }

  return formatWeight(quantity);
}

export function formatOrderDateTime(isoDate: string) {
  return new Intl.DateTimeFormat("en-PK", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(isoDate));
}
