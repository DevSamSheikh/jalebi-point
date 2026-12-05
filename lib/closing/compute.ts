import { roundMoney } from "@/lib/orders/format";
import type {
  DailyClosing,
  Expense,
  Order,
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

/** Summarises one business day's orders, items, and expenses. */
export function buildDayTotals(
  orders: Order[],
  itemRows: OrderItem[],
  expenses: Pick<Expense, "amount">[],
): { metrics: ClosingMetrics; items: SoldItem[] } {
  // Cancelled orders do not count as sales, but they still count as orders.
  const soldOrders = orders.filter((order) => order.status !== "cancelled");
  const soldOrderIds = new Set(soldOrders.map((order) => order.id));

  const products = new Map<string, SoldItem>();

  for (const item of itemRows) {
    if (!soldOrderIds.has(item.order_id)) {
      continue;
    }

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
      (a, b) =>
        b.revenue - a.revenue || a.productName.localeCompare(b.productName),
    ),
  };
}

export function buildClosingDay(
  dateKey: string,
  totals: { metrics: ClosingMetrics; items: SoldItem[] },
  closing: DailyClosing | null,
  closingTableReady = true,
): ClosingDay {
  return {
    dateKey,
    metrics: totals.metrics,
    items: totals.items,
    closing,
    closingTableReady,
  };
}
