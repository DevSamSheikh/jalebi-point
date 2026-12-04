import type {
  Order,
  OrderItem,
  PriceType,
  Product,
} from "@/lib/supabase/database.types";

/** One line in the cashier's in-progress order. */
export type CartLine = {
  id: string;
  product: Product;
  quantity: number;
};

/** A saved order line shown on the token screen. */
export type ReceiptLine = {
  name: string;
  priceType: PriceType;
  unitPrice: number;
  quantity: number;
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
