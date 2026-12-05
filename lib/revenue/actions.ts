"use server";

import { createClient } from "@/lib/supabase/server";
import { businessDateKey } from "@/lib/db/dates";

import {
  computeRevenueData,
  emptyRevenueData,
  getDateRange,
  type RevenueRange,
  type TimePeriod,
} from "./compute";

export type {
  DailySales,
  RevenueData,
  RevenueMetrics,
  RevenueRange,
  TimePeriod,
  TopProduct,
} from "./compute";

export async function getRevenueData(
  period: TimePeriod,
  range?: RevenueRange,
) {
  const supabase = await createClient();

  const { data: settingsRow } = await supabase
    .from("settings")
    .select("day_cutoff_time")
    .eq("id", 1)
    .maybeSingle();

  const { startKey, endKey } = getDateRange(
    period,
    range,
    businessDateKey(new Date(), settingsRow?.day_cutoff_time),
  );

  // Sales count every order that was not cancelled.
  const { data: orders, error: ordersError } = await supabase
    .from("orders")
    .select("*")
    .gte("order_date", startKey)
    .lte("order_date", endKey)
    .neq("status", "cancelled")
    .order("order_date", { ascending: true });

  if (ordersError || !orders) {
    return emptyRevenueData(startKey, endKey);
  }

  const orderIds = orders.map((order) => order.id);

  const [itemsResult, expensesResult] = await Promise.all([
    orderIds.length > 0
      ? supabase.from("order_items").select("*").in("order_id", orderIds)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("expenses")
      .select("*")
      .gte("expense_date", startKey)
      .lte("expense_date", endKey)
      .order("expense_date", { ascending: false }),
  ]);

  return computeRevenueData(
    orders,
    itemsResult.error ? [] : (itemsResult.data ?? []),
    expensesResult.data ?? [],
    startKey,
    endKey,
  );
}
