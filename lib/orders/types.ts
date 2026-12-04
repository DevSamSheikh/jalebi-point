import type {
  Order,
  OrderItem,
  PriceType,
  Product,
} from "@/lib/supabase/database.types";

export type { PriceType } from "@/lib/supabase/database.types";

export type OrderMode = "plate" | "weight" | "amount";

/** One line in the cashier's in-progress order. */
export type CartLine = {
  id: string;
  product: Product;
  /** Integer count of selling units (1, 2, 3...) */
  quantity: number;
  /** For weight-based products: weight in kg per unit (e.g., 0.167 for 167g) */
  unitWeight?: number;
  /** Price for ONE unit of this line */
  unitPrice: number;
  /** Display label for the unit (e.g., "167g" or "1 Plate") */
  unitLabel: string;
};

/** A saved order line shown on the token screen. */
export type ReceiptLine = {
  name: string;
  nameUr?: string | null;
  priceType: PriceType;
  mode?: OrderMode; // for display: amount mode shows Rs, weight shows weight
  unitPrice: number;
  quantity: number;
  weightGrams?: number; // for weight/amount modes
  amount?: number; // for amount mode only
  lineTotal: number;
};

/** The finished order shown on the token screen. */
export type CompletedOrder = {
  tokenNumber: number;
  createdAt: string;
  totalAmount: number;
  lines: ReceiptLine[];
};

export type CreateOrderResult =
  | { ok: true; order: Order; items: OrderItem[] }
  | { ok: false; message: string };

export type OrderActionResult =
  | { ok: true; message: string }
  | { ok: false; message: string };
