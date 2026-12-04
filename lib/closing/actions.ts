"use server";

import { revalidatePath } from "next/cache";

import { karachiDateKey, roundMoney } from "@/lib/orders/format";
import { createClient } from "@/lib/supabase/server";
import type {
  DailyClosing,
  OrderItem,
  PriceType,
} from "@/lib/supabase/database.types";

export type ClosingMetrics = {
  totalSales: number;
  totalOrders: number;
  servedOrders: number;
  pendingOrders: number;
  cancelledOrders: number;
  totalExpenses: number;
  netProfit: number;
};

export type SoldItem = {
  productName: string;
  priceType: PriceType;
  quantity: number;
  revenue: number;
};

export type ClosingDay = {
  dateKey: string;
  metrics: ClosingMetrics;
  items: SoldItem[];
  closing: DailyClosing | null;
  closingTableReady: boolean;
};

export type SaveClosingResult =
  | { ok: true; closing: DailyClosing }
  | { ok: false; message: string };

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_CASH = 9_999_999_999;
const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205"]);

function isMissingTable(code: string | undefined) {
  return Boolean(code && MISSING_TABLE_CODES.has(code));
}

function normalizeDateKey(value: string) {
  return DATE_KEY_PATTERN.test(value) ? value : karachiDateKey();
}

/** Orders, items, and expenses for one Asia/Karachi business date. */
async function getDayTotals(
  dateKey: string,
): Promise<{ metrics: ClosingMetrics; items: SoldItem[] }> {
  const supabase = await createClient();

  const [ordersResult, expensesResult] = await Promise.all([
    supabase.from("orders").select("*").eq("order_date", dateKey),
    supabase.from("expenses").select("amount").eq("expense_date", dateKey),
  ]);

  if (ordersResult.error || expensesResult.error) {
    throw new Error("Could not load this day's orders and expenses.");
  }

  const orders = ordersResult.data ?? [];
  const expenses = expensesResult.data ?? [];

  // Cancelled orders do not count as sales, but they still count as orders.
  const soldOrders = orders.filter((order) => order.status !== "cancelled");
  const orderIds = soldOrders.map((order) => order.id);

  let itemRows: OrderItem[] = [];

  if (orderIds.length > 0) {
    const { data, error } = await supabase
      .from("order_items")
      .select("*")
      .in("order_id", orderIds);

    if (error) {
      throw new Error("Could not load the items sold for this day.");
    }

    itemRows = data ?? [];
  }

  const products = new Map<string, SoldItem>();

  for (const item of itemRows) {
    const key = `${item.product_name}|${item.price_type}`;
    const existing = products.get(key);

    if (existing) {
      existing.quantity += item.quantity;
      existing.revenue = roundMoney(existing.revenue + item.line_total);
    } else {
      products.set(key, {
        productName: item.product_name,
        priceType: item.price_type,
        quantity: item.quantity,
        revenue: roundMoney(item.line_total),
      });
    }
  }

  const totalSales = roundMoney(
    soldOrders.reduce((sum, order) => sum + order.total_amount, 0),
  );
  const totalExpenses = roundMoney(
    expenses.reduce((sum, expense) => sum + expense.amount, 0),
  );

  return {
    metrics: {
      totalSales,
      totalOrders: orders.length,
      servedOrders: orders.filter((order) => order.status === "served").length,
      pendingOrders: orders.filter((order) => order.status === "pending").length,
      cancelledOrders: orders.filter((order) => order.status === "cancelled")
        .length,
      totalExpenses,
      netProfit: roundMoney(totalSales - totalExpenses),
    },
    items: [...products.values()].sort(
      (a, b) => b.revenue - a.revenue || a.productName.localeCompare(b.productName),
    ),
  };
}

/** Everything the Closing page needs for one date. */
export async function getClosingDay(
  dateKeyInput: string,
): Promise<ClosingDay> {
  const dateKey = normalizeDateKey(dateKeyInput);
  const supabase = await createClient();

  const [totals, closingResult] = await Promise.all([
    getDayTotals(dateKey),
    supabase
      .from("daily_closings")
      .select("*")
      .eq("closing_date", dateKey)
      .maybeSingle(),
  ]);

  const closingTableReady = !isMissingTable(closingResult.error?.code);

  if (closingResult.error && closingTableReady) {
    throw new Error("Could not load the saved closing for this date.");
  }

  return {
    dateKey,
    metrics: totals.metrics,
    items: totals.items,
    closing: closingResult.data ?? null,
    closingTableReady,
  };
}

/** Past closings, newest first. */
export async function getClosingHistory(limit = 30): Promise<DailyClosing[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("daily_closings")
    .select("*")
    .order("closing_date", { ascending: false })
    .limit(limit);

  if (error) {
    return [];
  }

  return data ?? [];
}

/**
 * Saves (or updates) the closing for a date. Totals are recomputed on the
 * server so the stored record always matches the day's orders and expenses.
 */
export async function saveDailyClosing(
  dateKeyInput: string,
  openingCash: number,
  countedCash: number,
): Promise<SaveClosingResult> {
  const dateKey = normalizeDateKey(dateKeyInput);

  if (dateKey > karachiDateKey()) {
    return { ok: false, message: "A future date cannot be closed." };
  }

  if (
    !Number.isFinite(openingCash) ||
    openingCash < 0 ||
    openingCash > MAX_CASH
  ) {
    return { ok: false, message: "Opening cash must be zero or more." };
  }

  if (
    !Number.isFinite(countedCash) ||
    countedCash < 0 ||
    countedCash > MAX_CASH
  ) {
    return { ok: false, message: "Counted cash must be zero or more." };
  }

  let totals: Awaited<ReturnType<typeof getDayTotals>>;

  try {
    totals = await getDayTotals(dateKey);
  } catch {
    return {
      ok: false,
      message: "Could not read this day's totals. Please try again.",
    };
  }

  const roundedOpening = roundMoney(openingCash);
  const roundedCounted = roundMoney(countedCash);
  const expectedCash = roundMoney(
    roundedOpening + totals.metrics.totalSales - totals.metrics.totalExpenses,
  );
  const difference = roundMoney(roundedCounted - expectedCash);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("daily_closings")
    .upsert(
      {
        closing_date: dateKey,
        total_sales: totals.metrics.totalSales,
        total_orders: totals.metrics.totalOrders,
        served_orders: totals.metrics.servedOrders,
        pending_orders: totals.metrics.pendingOrders,
        cancelled_orders: totals.metrics.cancelledOrders,
        total_expenses: totals.metrics.totalExpenses,
        net_profit: totals.metrics.netProfit,
        opening_cash: roundedOpening,
        counted_cash: roundedCounted,
        difference,
        closed_at: new Date().toISOString(),
      },
      { onConflict: "closing_date" },
    )
    .select()
    .single();

  if (error || !data) {
    return {
      ok: false,
      message: isMissingTable(error?.code)
        ? "The daily_closings table does not exist yet. Run the Supabase migration, then try again."
        : "Could not save the closing. Please try again.",
    };
  }

  revalidatePath("/closing");

  return { ok: true, closing: data };
}
