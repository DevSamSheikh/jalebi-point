"use client";

import { businessDateKey } from "@/lib/db/dates";
import { db } from "@/lib/db/local-db";
import {
  getDayCutoffTime,
  getDeviceCode,
  tokenCounterKey,
  tokenHighWaterKey,
} from "@/lib/db/prefs";
import type {
  CreateOrderItem,
  Order,
  OrderItem,
  OrderType,
} from "@/lib/supabase/database.types";
import { sortOrders, type CachedOrder } from "@/lib/orders/sort";
import type { CreateOrderResult } from "@/lib/orders/types";

export type LocalOrders = {
  orders: Order[];
  itemsByOrderId: Record<string, OrderItem[]>;
};

async function loadOrderItems(
  orders: Order[],
): Promise<Record<string, OrderItem[]>> {
  const itemsByOrderId: Record<string, OrderItem[]> = {};

  if (orders.length === 0) {
    return itemsByOrderId;
  }

  const items = await db.order_items
    .where("order_id")
    .anyOf(orders.map((order) => order.id))
    .toArray();

  for (const item of items) {
    (itemsByOrderId[item.order_id] ??= []).push(item);
  }

  for (const list of Object.values(itemsByOrderId)) {
    list.sort(
      (a, b) => a.position - b.position || a.id.localeCompare(b.id),
    );
  }

  return itemsByOrderId;
}

/**
 * The most recent cached orders, newest first, with their items. Today's
 * orders and every pending order are always included, even when they fall
 * outside the recent window, so the Orders page never hides an open token.
 */
export async function getLocalOrders(limit = 50): Promise<LocalOrders> {
  const todayKey = businessDateKey(new Date(), await getDayCutoffTime());

  const [recent, today, pending] = await Promise.all([
    db.orders.orderBy("created_at").reverse().limit(limit).toArray(),
    db.orders.where("order_date").equals(todayKey).toArray(),
    db.orders.where("status").equals("pending").toArray(),
  ]);

  const seen = new Set<string>();
  const orders = sortOrders(
    [...recent, ...today, ...pending].filter((order) => {
      if (seen.has(order.id)) {
        return false;
      }
      seen.add(order.id);
      return true;
    }),
  );

  return { orders, itemsByOrderId: await loadOrderItems(orders) };
}

/**
 * Cached orders whose business date (order_date) falls inside the
 * YYYY-MM-DD range, newest first, with their items. Used by the Orders
 * page date filter; the cache covers roughly the last 60 days.
 */
export async function getLocalOrdersInRange(
  fromKey: string,
  toKey: string,
): Promise<LocalOrders> {
  const orders = sortOrders(
    await db.orders
      .where("order_date")
      .between(fromKey, toKey, true, true)
      .toArray(),
  );

  return { orders, itemsByOrderId: await loadOrderItems(orders) };
}

export function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const value = Math.floor(Math.random() * 16);
    return (char === "x" ? value : (value & 0x3) | 0x8).toString(16);
  });
}

/**
 * Saves a new order and its items in Dexie right away, assigns the next token
 * number from the local daily counter, and queues the order for sync_order().
 * Everything happens in one transaction so two quick taps never share a number.
 */
export async function createLocalOrder(
  items: CreateOrderItem[],
  orderType: OrderType = "takeaway",
): Promise<CreateOrderResult> {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      ok: false,
      message: "Add at least one item before generating a token.",
    };
  }

  try {
    return await db.transaction(
      "rw",
      [db.orders, db.order_items, db.sync_queue, db.kv, db.settings],
      async () => {
        const orderDate = businessDateKey(new Date(), await getDayCutoffTime());
        const deviceCode = await getDeviceCode();
        const counterKey = tokenCounterKey(orderDate, deviceCode);
        const highWaterKey = tokenHighWaterKey(orderDate);

        const counterRow = await db.kv.get(counterKey);
        const storedLast =
          typeof counterRow?.value === "number" ? counterRow.value : 0;
        const highWaterRow = await db.kv.get(highWaterKey);
        const highWater =
          typeof highWaterRow?.value === "number" ? highWaterRow.value : 0;

        // Never reuse a number: also look at orders already saved for today,
        // in case the counter was cleared but the orders are still here.
        const todaysOrders = await db.orders
          .where("order_date")
          .equals(orderDate)
          .toArray();
        const localMax = todaysOrders.reduce(
          (max, order) =>
            (order.device_code ?? null) === deviceCode
              ? Math.max(max, order.token_number)
              : max,
          0,
        );

        // Offline with no local data at all, any number would be a guess:
        // another device may already have used it today. Warn instead.
        const offline =
          typeof navigator !== "undefined" && navigator.onLine === false;
        if (offline && storedLast === 0 && highWater === 0) {
          const anyOrders = await db.orders.count();
          if (anyOrders === 0) {
            return {
              ok: false as const,
              message:
                "Offline and this device has no saved orders yet. Connect to the internet once so token numbers continue safely, then try again.",
            };
          }
        }

        // The high-water mark spans every device code this device has used
        // today, so setting, changing, or removing the code never restarts
        // the count in the middle of a business day.
        const tokenNumber =
          Math.max(storedLast, highWater, localMax) + 1;

        await db.kv.put({ key: counterKey, value: tokenNumber });
        await db.kv.put({ key: highWaterKey, value: tokenNumber });

        const orderId = newId();
        const createdAt = new Date().toISOString();

        // Device-local sequence for the shared order sort: breaks ties
        // between orders created in the same millisecond. Never synced.
        const seqRow = await db.kv.get("order_seq");
        const sortSeq =
          (typeof seqRow?.value === "number" ? seqRow.value : 0) + 1;
        await db.kv.put({ key: "order_seq", value: sortSeq });

        const orderItems: OrderItem[] = items.map((item, index) => ({
          id: newId(),
          order_id: orderId,
          product_name: item.product_name,
          price_type: item.price_type,
          unit_price: item.unit_price,
          quantity: item.quantity,
          line_total: Math.round(item.unit_price * item.quantity),
          position: index,
        }));

        const order: CachedOrder = {
          id: orderId,
          token_number: tokenNumber,
          order_date: orderDate,
          device_code: deviceCode,
          total_amount: orderItems.reduce(
            (sum, item) => sum + item.line_total,
            0,
          ),
          status: "pending",
          order_type: orderType,
          token_conflict: false,
          created_at: createdAt,
          sort_seq: sortSeq,
          served_at: null,
          status_changed_at: null,
        };

        await db.orders.add(order);
        await db.order_items.bulkAdd(orderItems);
        await db.sync_queue.add({
          entity: "orders",
          operation: "create",
          payload: { order, items: orderItems },
          created_at: createdAt,
        });

        return { ok: true as const, order, items: orderItems };
      },
    );
  } catch {
    return {
      ok: false,
      message:
        "Could not save the order on this device. Please try again.",
    };
  }
}

export type OrderStatusResult =
  | { ok: true; message: string }
  | { ok: false; message: string };

/**
 * Marks a pending order served or cancelled in Dexie right away and queues
 * the change for sync_order_status(). A served order can never go back to
 * pending on this device, and the queued timestamp lets the server keep
 * whichever change is newest.
 */
export async function setLocalOrderStatus(
  orderId: string,
  status: "served" | "cancelled",
): Promise<OrderStatusResult> {
  try {
    return await db.transaction(
      "rw",
      [db.orders, db.sync_queue],
      async () => {
        const order = await db.orders.get(orderId);

        if (!order) {
          return {
            ok: false as const,
            message: "Order not found on this device.",
          };
        }

        if (order.status !== "pending") {
          return {
            ok: false as const,
            message: "Only a pending order can change status.",
          };
        }

        const changedAt = new Date().toISOString();
        const servedAt = status === "served" ? changedAt : null;

        await db.orders.update(orderId, {
          status,
          served_at: servedAt,
          status_changed_at: changedAt,
        });
        await db.sync_queue.add({
          entity: "orders",
          operation: "update",
          payload: {
            id: orderId,
            status,
            served_at: servedAt,
            status_changed_at: changedAt,
          },
          created_at: changedAt,
        });

        return {
          ok: true as const,
          message:
            status === "served" ? "Order marked as served." : "Order cancelled.",
        };
      },
    );
  } catch {
    return {
      ok: false,
      message: "Could not update the order on this device. Please try again.",
    };
  }
}
