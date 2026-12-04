"use server";

import { createClient } from "@/lib/supabase/server";
import type { Order, OrderItem } from "@/lib/supabase/database.types";

export async function getOrdersWithItems(): Promise<{
  orders: Order[];
  itemsByOrderId: Record<number, OrderItem[]>;
}> {
  const supabase = await createClient();

  const { data: orders, error: ordersError } = await supabase
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  if (ordersError || !orders) {
    return { orders: [], itemsByOrderId: {} };
  }

  const orderIds = orders.map((order) => order.id);

  const { data: items, error: itemsError } = await supabase
    .from("order_items")
    .select("*")
    .in("order_id", orderIds)
    .order("id", { ascending: true });

  const itemsByOrderId: Record<number, OrderItem[]> = {};

  if (!itemsError && items) {
    for (const item of items) {
      if (!itemsByOrderId[item.order_id]) {
        itemsByOrderId[item.order_id] = [];
      }
      itemsByOrderId[item.order_id].push(item);
    }
  }

  return { orders, itemsByOrderId };
}
