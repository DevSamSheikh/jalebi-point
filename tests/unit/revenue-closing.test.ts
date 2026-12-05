import { describe, expect, it } from "vitest";

import { computeRevenueData, getDateRange } from "@/lib/revenue/compute";
import { buildDayTotals } from "@/lib/closing/compute";
import type {
  Expense,
  Order,
  OrderItem,
} from "@/lib/supabase/database.types";

function order(overrides: Partial<Order>): Order {
  return {
    id: "o1",
    token_number: 1,
    order_date: "2026-12-05",
    device_code: null,
    total_amount: 0,
    status: "served",
    created_at: "2026-12-05T05:00:00.000Z",
    served_at: null,
    status_changed_at: null,
    ...overrides,
  } as Order;
}

function item(overrides: Partial<OrderItem>): OrderItem {
  return {
    id: "i1",
    order_id: "o1",
    product_name: "Jalebi",
    price_type: "kg",
    unit_price: 800,
    quantity: 0.5,
    line_total: 400,
    position: 0,
    ...overrides,
  } as OrderItem;
}

function expense(overrides: Partial<Expense>): Expense {
  return {
    id: "e1",
    title: "Sugar",
    amount: 500,
    category: "Ingredients",
    expense_date: "2026-12-05",
    created_at: "2026-12-05T05:00:00.000Z",
    ...overrides,
  } as Expense;
}

describe("computeRevenueData", () => {
  it("excludes cancelled orders from sales but counts them nowhere", () => {
    const orders = [
      order({ id: "o1", total_amount: 400, status: "served" }),
      order({ id: "o2", total_amount: 300, status: "cancelled" }),
      order({ id: "o3", total_amount: 200, status: "pending" }),
    ];
    // getRevenueData filters cancelled before calling; simulate that here.
    const counted = orders.filter((o) => o.status !== "cancelled");

    const data = computeRevenueData(counted, [], [], "2026-12-05", "2026-12-05");

    expect(data.metrics.totalSales).toBe(600);
    expect(data.metrics.totalOrders).toBe(2);
    expect(data.metrics.netProfit).toBe(600);
    expect(data.metrics.averageOrder).toBe(300);
  });

  it("subtracts expenses from sales for net profit", () => {
    const orders = [order({ total_amount: 1000 })];
    const expenses = [expense({ amount: 250 }), expense({ amount: 50 })];

    const data = computeRevenueData(orders, [], expenses, "2026-12-05", "2026-12-05");

    expect(data.metrics.totalSales).toBe(1000);
    expect(data.metrics.totalExpenses).toBe(300);
    expect(data.metrics.netProfit).toBe(700);
  });

  it("builds a daily sales entry for every day in range", () => {
    const data = computeRevenueData([], [], [], "2026-12-03", "2026-12-05");
    expect(data.dailySales.map((d) => d.date)).toEqual([
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
    ]);
  });

  it("aggregates top products by quantity and revenue", () => {
    const items = [
      item({ id: "i1", product_name: "Jalebi", quantity: 0.5, line_total: 400 }),
      item({ id: "i2", product_name: "Jalebi", quantity: 0.25, line_total: 200, order_id: "o2" }),
      item({ id: "i3", product_name: "Gulab", price_type: "plate", quantity: 3, line_total: 450, order_id: "o2" }),
    ];

    const data = computeRevenueData([order({})], items, [], "2026-12-05", "2026-12-05");
    const jalebi = data.topProducts.find((p) => p.productName === "Jalebi");
    const gulab = data.topProducts.find((p) => p.productName === "Gulab");

    expect(jalebi?.quantitySold).toBeCloseTo(0.75);
    expect(jalebi?.revenue).toBe(600);
    expect(gulab?.quantitySold).toBe(3);
    expect(gulab?.revenue).toBe(450);
    // Sorted by quantity sold first, then revenue.
    expect(data.topProducts[0].productName).toBe("Gulab");
  });
});

describe("getDateRange", () => {
  it("returns today for the today period", () => {
    const range = getDateRange("today");
    expect(range.startKey).toBe(range.endKey);
    expect(range.startKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("normalizes a reversed custom range", () => {
    const range = getDateRange("custom", {
      startKey: "2026-12-10",
      endKey: "2026-12-01",
    });
    expect(range).toEqual({ startKey: "2026-12-01", endKey: "2026-12-10" });
  });
});

describe("buildDayTotals (closing)", () => {
  it("excludes cancelled orders from sales and items", () => {
    const orders = [
      order({ id: "o1", total_amount: 400, status: "served" }),
      order({ id: "o2", total_amount: 300, status: "cancelled" }),
      order({ id: "o3", total_amount: 200, status: "pending" }),
    ];
    const items = [
      item({ order_id: "o1", line_total: 400, quantity: 0.5 }),
      item({ order_id: "o2", line_total: 300, id: "i2", quantity: 0.4 }),
      item({ order_id: "o3", line_total: 200, id: "i3", product_name: "Rasmalai", quantity: 0.25 }),
    ];

    const totals = buildDayTotals(orders, items, [expense({ amount: 100 })]);

    expect(totals.metrics.totalSales).toBe(600); // served + pending, not cancelled
    expect(totals.metrics.totalOrders).toBe(3);
    expect(totals.metrics.servedOrders).toBe(1);
    expect(totals.metrics.pendingOrders).toBe(1);
    expect(totals.metrics.cancelledOrders).toBe(1);
    expect(totals.metrics.totalExpenses).toBe(100);
    expect(totals.metrics.netProfit).toBe(500);
    expect(totals.items).toHaveLength(2); // cancelled order's item excluded
    expect(totals.items.reduce((s, i) => s + i.revenue, 0)).toBe(600);
  });

  it("computes expected cash inputs used by saveLocalClosing", () => {
    const totals = buildDayTotals(
      [order({ total_amount: 1000, status: "served" })],
      [item({ line_total: 1000 })],
      [expense({ amount: 200 })],
    );

    const openingCash = 500;
    const countedCash = 1300;
    const expectedCash =
      Math.round(openingCash + totals.metrics.totalSales - totals.metrics.totalExpenses);
    const difference = Math.round(countedCash - expectedCash);

    expect(expectedCash).toBe(1300);
    expect(difference).toBe(0);
  });
});
