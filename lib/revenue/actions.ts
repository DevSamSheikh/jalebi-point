"use server";

import { roundMoney } from "@/lib/orders/format";
import { createClient } from "@/lib/supabase/server";
import type {
  Expense,
  OrderItem,
  PriceType,
} from "@/lib/supabase/database.types";

export type TimePeriod = "today" | "week" | "month" | "custom";

export type RevenueRange = {
  startKey: string;
  endKey: string;
};

export type RevenueMetrics = {
  totalSales: number;
  totalOrders: number;
  totalExpenses: number;
  netProfit: number;
  averageOrder: number;
};

export type DailySales = {
  date: string;
  sales: number;
  expenses: number;
};

export type TopProduct = {
  productName: string;
  quantitySold: number;
  priceType: PriceType;
  revenue: number;
};

export type RevenueData = {
  metrics: RevenueMetrics;
  dailySales: DailySales[];
  topProducts: TopProduct[];
  expenses: Expense[];
  startKey: string;
  endKey: string;
};

const karachiDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Karachi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function parseDateKey(key: string) {
  const [year, month, day] = key.split("-").map(Number);

  return new Date(Date.UTC(year, month - 1, day));
}

function shiftDateKey(key: string, days: number) {
  const date = parseDateKey(key);
  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

/** The Asia/Karachi calendar date as YYYY-MM-DD. */
function karachiDateKey(date: Date = new Date()) {
  return karachiDateFormatter.format(date);
}

function isDateKey(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(parseDateKey(value).getTime())
  );
}

/** First and last Asia/Karachi day of the selected period. */
function getDateRange(
  period: TimePeriod,
  range?: RevenueRange,
): {
  startKey: string;
  endKey: string;
} {
  if (
    period === "custom" &&
    range &&
    isDateKey(range.startKey) &&
    isDateKey(range.endKey)
  ) {
    return range.startKey <= range.endKey
      ? { startKey: range.startKey, endKey: range.endKey }
      : { startKey: range.endKey, endKey: range.startKey };
  }

  const todayKey = karachiDateKey();

  if (period === "week") {
    // Weeks run Monday to Sunday.
    const mondayOffset = (parseDateKey(todayKey).getUTCDay() + 6) % 7;
    const startKey = shiftDateKey(todayKey, -mondayOffset);

    return { startKey, endKey: shiftDateKey(startKey, 6) };
  }

  if (period === "month") {
    const [year, month] = todayKey.split("-").map(Number);
    const startKey = `${year}-${String(month).padStart(2, "0")}-01`;
    const nextMonthKey = new Date(Date.UTC(year, month, 1))
      .toISOString()
      .slice(0, 10);

    return { startKey, endKey: shiftDateKey(nextMonthKey, -1) };
  }

  return { startKey: todayKey, endKey: todayKey };
}

function emptyRevenueData(startKey: string, endKey: string): RevenueData {
  return {
    metrics: {
      totalSales: 0,
      totalOrders: 0,
      totalExpenses: 0,
      netProfit: 0,
      averageOrder: 0,
    },
    dailySales: [],
    topProducts: [],
    expenses: [],
    startKey,
    endKey,
  };
}

export async function getRevenueData(
  period: TimePeriod,
  range?: RevenueRange,
): Promise<RevenueData> {
  const supabase = await createClient();
  const { startKey, endKey } = getDateRange(period, range);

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
      : Promise.resolve({ data: [] as OrderItem[], error: null }),
    supabase
      .from("expenses")
      .select("*")
      .gte("expense_date", startKey)
      .lte("expense_date", endKey)
      .order("expense_date", { ascending: false }),
  ]);

  const items = itemsResult.error ? [] : (itemsResult.data ?? []);
  const expenses = expensesResult.data ?? [];

  const totalSales = roundMoney(
    orders.reduce((sum, order) => sum + order.total_amount, 0),
  );
  const totalOrders = orders.length;
  const totalExpenses = roundMoney(
    expenses.reduce((sum, expense) => sum + expense.amount, 0),
  );
  const netProfit = totalSales - totalExpenses;
  const averageOrder = totalOrders > 0 ? roundMoney(totalSales / totalOrders) : 0;

  // Build every day of the period so the chart keeps an even axis.
  const dailySales: DailySales[] = [];

  for (
    let key = startKey;
    key <= endKey;
    key = shiftDateKey(key, 1)
  ) {
    dailySales.push({ date: key, sales: 0, expenses: 0 });
  }

  const dayByKey = new Map(dailySales.map((day) => [day.date, day]));

  for (const order of orders) {
    const day = dayByKey.get(order.order_date);

    if (day) {
      day.sales = roundMoney(day.sales + order.total_amount);
    }
  }

  for (const expense of expenses) {
    const day = dayByKey.get(expense.expense_date);

    if (day) {
      day.expenses = roundMoney(day.expenses + expense.amount);
    }
  }

  const productsByName = new Map<string, TopProduct>();

  for (const item of items) {
    const existing = productsByName.get(item.product_name);

    if (existing) {
      existing.quantitySold += item.quantity;
      existing.revenue = roundMoney(existing.revenue + item.line_total);
    } else {
      productsByName.set(item.product_name, {
        productName: item.product_name,
        quantitySold: item.quantity,
        priceType: item.price_type,
        revenue: roundMoney(item.line_total),
      });
    }
  }

  const topProducts = [...productsByName.values()]
    .sort((a, b) => b.quantitySold - a.quantitySold || b.revenue - a.revenue)
    .slice(0, 5);

  return {
    metrics: {
      totalSales,
      totalOrders,
      totalExpenses,
      netProfit,
      averageOrder,
    },
    dailySales,
    topProducts,
    expenses,
    startKey,
    endKey,
  };
}
