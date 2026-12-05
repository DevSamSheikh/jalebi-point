import type { Order } from "@/lib/supabase/database.types";

/**
 * The fields the order list sorts on. `sort_seq` is a device-local sequence
 * number assigned when the token is created; it exists only in the Dexie
 * cache, never on the server.
 */
export type OrderSortFields = Pick<Order, "id" | "created_at"> & {
  sort_seq?: number | null;
};

export type CachedOrder = Order & { sort_seq?: number };

function createdAtMs(order: OrderSortFields) {
  const ms = Date.parse(order.created_at);

  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * The one order used everywhere orders are listed: newest token on top,
 * oldest (T-1) at the bottom. Sorts by the device-side creation time with
 * millisecond precision, then the local sequence number, then the id, so a
 * sync, a realtime update, a reload, or an order from the other device can
 * never move an existing card. Status and updated_at are never consulted.
 */
export function compareOrders(a: OrderSortFields, b: OrderSortFields) {
  const timeDiff = createdAtMs(b) - createdAtMs(a);
  if (timeDiff !== 0) {
    return timeDiff;
  }

  const seqDiff = (b.sort_seq ?? 0) - (a.sort_seq ?? 0);
  if (seqDiff !== 0) {
    return seqDiff;
  }

  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Returns a new array sorted newest-first; the input is not modified. */
export function sortOrders<T extends OrderSortFields>(orders: T[]): T[] {
  return [...orders].sort(compareOrders);
}
