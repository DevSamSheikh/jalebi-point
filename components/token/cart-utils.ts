import { formatMoney, formatQuantity, formatWeight, round3, roundMoney } from "@/lib/orders/format";
import type { PriceType, Product } from "@/lib/supabase/database.types";

export type Unit = PriceType;
export type OrderMode = "plate" | "weight" | "amount";

/** One line in the cashier's draft order. */
export type TokenLine = {
  id: string; // unique ID for each line
  product: Product;
  mode: OrderMode;
  weightGrams: number; // selected weight in grams (for weight/amount modes)
  amount: number; // selected amount in rupees (for amount mode only, 0 for weight/plate)
  quantity: number; // order quantity (1 for weight/amount, can be >1 for plate)
};

// how much the +/- buttons in the order list change the quantity
export const STEP: Record<Unit, number> = { kg: 0.25, plate: 1 };

export const UNIT_TAG: Record<Unit, string> = {
  kg: "per kg",
  plate: "per plate",
};

export const formatQty = (line: TokenLine, currencySymbol: string = "Rs") => {
  const packs = line.quantity > 1 ? ` × ${line.quantity}` : "";
  if (line.mode === "amount") {
    return `${formatWeight(line.weightGrams / 1000)} (${formatMoney(line.amount, currencySymbol)})${packs}`;
  }
  if (line.mode === "weight") {
    return `${formatWeight(line.weightGrams / 1000)}${packs}`;
  }
  return formatQuantity(line.quantity, "plate");
};

/** Total pieces in the cart: plates plus weight/amount packs. */
export const totalItemCount = (items: TokenLine[]) =>
  items.reduce((sum, line) => sum + line.quantity, 0);

// price of ONE pack/selection before multiplying by quantity
export const packPrice = (line: TokenLine) => {
  if (line.mode === "amount") return line.amount;
  if (line.mode === "weight") {
    return roundMoney((line.weightGrams / 1000) * line.product.price);
  }
  return line.product.price;
};

export const lineTotal = (line: TokenLine) => roundMoney(packPrice(line) * line.quantity);

/** Grams of a per-kg product that a rupee amount buys at the given price. */
export const rupeesToGrams = (amount: number, pricePerKg: number) =>
  pricePerKg > 0 ? round3((amount / pricePerKg) * 1000) : 0;

/** Whole-rupee price of a weight in grams at a per-kg price. */
export const gramsToRupees = (weightGrams: number, pricePerKg: number) =>
  roundMoney((weightGrams / 1000) * pricePerKg);

export { formatMoney, round3 };
