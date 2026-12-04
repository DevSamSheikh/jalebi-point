"use server";

import { createClient } from "@/lib/supabase/server";
import type { OrderItem, Expense } from "@/lib/supabase/database.types";

export type TimePeriod = "today" | "week" | "month";

export type RevenueMetrics = {
  totalSales: number;
  totalOrders: number;
  totalExpenses: number;
  netProfit: number;
};

export type DailySales = {
  date: string;
  sales: number;
};

export type TopProduct = {
  productName: string;
  quantitySold: number;
};

export type RevenueData = {
  metrics: RevenueMetrics;
  dailySales: DailySales[];
  topProducts: TopProduct[];
  expenses: Expense[];
};

function getDateRange(period: TimePeriod): { start: Date; end: Date } {
  const now = new Date();
  const karachiOffset = 5 * 60; // UTC+5 in minutes

  const start = new Date(now);
  const end = new Date(now);

  // Adjust to Asia/Karachi timezone
  start.setMinutes(start.getMinutes() + karachiOffset);
  end.setMinutes(end.getMinutes() + karachiOffset);

  if (period === "today") {
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
  } else if (period === "week") {
    const dayOfWeek = start.getDay();
    const diff = start.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
    start.setDate(diff);
    start.setHours(0, 0, 0, 0);
    end.setDate(diff + 6);
    end.setHours(23, 59, 59, 999);
  } else if (period === "month") {
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
    end.setMonth(end.getMonth() + 1, 0);
    end.setHours(23, 59, 59, 999);
  }

  // Convert back to UTC for database queries
  start.setMinutes(start.getMinutes() - karachiOffset);
  end.setMinutes(end.getMinutes() - karachiOffset);

  return { start, end };
}

function formatKarachiDate(date: Date): string {
  const karachiOffset = 5 * 60;
  const karachiDate = new Date(date.getTime() + karachiOffset * 60000);
  return karachiDate.toISOString().split("T")[0];
}

export async function getRevenueData(
  period: TimePeriod,
): Promise<RevenueData> {
  const supabase = await createClient();
  const { start, end } = getDateRange(period);

  // Fetch non-cancelled orders
  const { data: orders, error: ordersError } = await supabase
    .from("orders")
    .select("*")
    .gte("created_at", start.toISOString())
    .lte("created_at", end.toISOString())
    .neq("status", "cancelled")
    .order("created_at", { ascending: true });

  if (ordersError || !orders) {
    return {
      metrics: { totalSales: 0, totalOrders: 0, totalExpenses: 0, netProfit: 0 },
      dailySales: [],
      topProducts: [],
      expenses: [],
    };
  }

  // Fetch order items
  const orderIds = orders.map((order) => order.id);
  const { data: items, error: itemsError } = await supabase
    .from("order_items")
    .select("*")
    .in("order_id", orderIds);

  // Fetch expenses
  const { data: expenses } = await supabase
    .from("expenses")
    .select("*")
    .gte("expense_date", formatKarachiDate(start))
    .lte("expense_date", formatKarachiDate(end))
    .order("expense_date", { ascending: false });

  const itemsByOrderId: Record<number, OrderItem[]> = {};
  if (!itemsError && items) {
    for (const item of items) {
      if (!itemsByOrderId[item.order_id]) {
        itemsByOrderId[item.order_id] = [];
      }
      itemsByOrderId[item.order_id].push(item);
    }
  }

  // Calculate metrics
  const totalSales = orders.reduce((sum, order) => sum + order.total_amount, 0);
  const totalOrders = orders.length;
  const totalExpenses = (expenses ?? []).reduce(
    (sum, expense) => sum + expense.amount,
    0,
  );
  const netProfit = totalSales - totalExpenses;

  // Calculate daily sales
  const dailySalesMap: Record<string, number> = {};
  for (const order of orders) {
    const date = formatKarachiDate(new Date(order.created_at));
    dailySalesMap[date] = (dailySalesMap[date] || 0) + order.total_amount;
  }

  const dailySales: DailySales[] = Object.entries(dailySalesMap)
    .map(([date, sales]) => ({ date, sales }))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Calculate top products
  const productSales: Record<string, number> = {};
  if (!itemsError && items) {
    for (const item of items) {
      productSales[item.product_name] =
        (productSales[item.product_name] || 0) + item.quantity;
    }
  }

  const topProducts: TopProduct[] = Object.entries(productSales)
    .map(([productName, quantitySold]) => ({ productName, quantitySold }))
    .sort((a, b) => b.quantitySold - a.quantitySold)
    .slice(0, 5);

  return {
    metrics: { totalSales, totalOrders, totalExpenses, netProfit },
    dailySales,
    topProducts,
    expenses: expenses ?? [],
  };
}
