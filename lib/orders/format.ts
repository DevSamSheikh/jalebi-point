import type { OrderMode, PriceType } from "@/lib/orders/types";

const moneyFormatter = new Intl.NumberFormat("en-PK", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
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

/** Whole rupees only: pricing never keeps or shows paise. */
export function roundMoney(value: number) {
  return Math.round(value);
}

export function formatMoney(amount: number, currencySymbol: string = "Rs") {
  return `${currencySymbol} ${moneyFormatter.format(amount)}`;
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

const karachiDateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Karachi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The Asia/Karachi calendar date as YYYY-MM-DD, matching orders.order_date. */
export function karachiDateKey(date: Date = new Date()) {
  return karachiDateKeyFormatter.format(date);
}

/** Short counter time: "8:13 PM" today, otherwise "4 Dec, 8:13 PM". */
export function formatOrderTime(isoDate: string) {
  const date = new Date(isoDate);

  const time = new Intl.DateTimeFormat("en-PK", {
    timeZone: "Asia/Karachi",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);

  if (karachiDateKey(date) === karachiDateKey()) {
    return time;
  }

  const day = new Intl.DateTimeFormat("en-PK", {
    timeZone: "Asia/Karachi",
    day: "numeric",
    month: "short",
  }).format(date);

  return `${day}, ${time}`;
}

/** Compact quantity for order cards: "3×" for plates, "500 g" for weight. */
export function formatOrderItemQuantity(
  quantity: number,
  priceType: PriceType,
) {
  return priceType === "plate" ? `${quantity}×` : formatWeight(quantity);
}

/** Format quantity for receipt display based on order mode */
export function formatReceiptQuantity(
  quantity: number,
  priceType: PriceType,
  mode?: OrderMode,
  weightGrams?: number,
  amount?: number,
  currencySymbol: string = "Rs",
) {
  const packs = quantity > 1 ? ` × ${quantity}` : "";
  if (mode === "amount" && weightGrams) {
    return `${formatWeight(weightGrams / 1000)} (${formatMoney(amount || 0, currencySymbol)})${packs}`;
  }
  if (mode === "weight" && weightGrams) {
    return `${formatWeight(weightGrams / 1000)}${packs}`;
  }
  return formatQuantity(quantity, priceType);
}
