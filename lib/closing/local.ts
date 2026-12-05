"use client";

import { db } from "@/lib/db/local-db";
import { businessDateKey } from "@/lib/db/dates";
import { getDayCutoffTime } from "@/lib/db/prefs";
import { newId } from "@/lib/orders/local";
import { roundMoney } from "@/lib/orders/format";
import type { DailyClosing } from "@/lib/supabase/database.types";

import {
  buildClosingDay,
  buildDayTotals,
  type ClosingDay,
} from "./compute";

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Same shape as the server loader, read from the local cache. */
export async function getClosingDay(
  dateKeyInput: string,
): Promise<ClosingDay> {
  const dateKey = DATE_KEY_PATTERN.test(dateKeyInput)
    ? dateKeyInput
    : businessDateKey(new Date(), await getDayCutoffTime());

  const orders = await db.orders.where("order_date").equals(dateKey).toArray();
  const expenses = await db.expenses
    .where("expense_date")
    .equals(dateKey)
    .toArray();

  const soldOrderIds = orders
    .filter((order) => order.status !== "cancelled")
    .map((order) => order.id);

  const items = soldOrderIds.length
    ? await db.order_items.where("order_id").anyOf(soldOrderIds).toArray()
    : [];

  const closing =
    (await db.daily_closings.where("closing_date").equals(dateKey).first()) ??
    null;

  return buildClosingDay(
    dateKey,
    buildDayTotals(orders, items, expenses),
    closing,
  );
}

/** Past closings, newest first. */
export async function getClosingHistory(limit = 30): Promise<DailyClosing[]> {
  return db.daily_closings
    .orderBy("closing_date")
    .reverse()
    .limit(limit)
    .toArray();
}

export type SaveClosingResult =
  | { ok: true; closing: DailyClosing }
  | { ok: false; message: string };

const MAX_CASH = 9_999_999_999;

/**
 * Saves (or updates) the closing for a date in Dexie and queues it for sync.
 * Totals come from the local cache, so the numbers match what the Revenue and
 * Orders pages show on this device. The sync upserts on closing_date.
 */
export async function saveLocalClosing(
  dateKeyInput: string,
  openingCash: number,
  countedCash: number,
): Promise<SaveClosingResult> {
  const dayCutoff = await getDayCutoffTime();
  const dateKey = DATE_KEY_PATTERN.test(dateKeyInput)
    ? dateKeyInput
    : businessDateKey(new Date(), dayCutoff);

  if (dateKey > businessDateKey(new Date(), dayCutoff)) {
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

  const day = await getClosingDay(dateKey);

  const roundedOpening = roundMoney(openingCash);
  const roundedCounted = roundMoney(countedCash);
  const expectedCash = roundMoney(
    roundedOpening + day.metrics.totalSales - day.metrics.totalExpenses,
  );
  const difference = roundMoney(roundedCounted - expectedCash);
  const closedAt = new Date().toISOString();

  try {
    return await db.transaction(
      "rw",
      [db.daily_closings, db.sync_queue],
      async () => {
        const existing = await db.daily_closings
          .where("closing_date")
          .equals(dateKey)
          .first();

        const closing: DailyClosing = {
          id: existing?.id ?? newId(),
          closing_date: dateKey,
          total_sales: day.metrics.totalSales,
          total_orders: day.metrics.totalOrders,
          served_orders: day.metrics.servedOrders,
          pending_orders: day.metrics.pendingOrders,
          cancelled_orders: day.metrics.cancelledOrders,
          total_expenses: day.metrics.totalExpenses,
          net_profit: day.metrics.netProfit,
          opening_cash: roundedOpening,
          counted_cash: roundedCounted,
          difference,
          closed_at: closedAt,
        };

        await db.daily_closings.put(closing);
        await db.sync_queue.add({
          entity: "daily_closings",
          operation: existing ? "update" : "create",
          payload: closing,
          created_at: closedAt,
        });

        return { ok: true as const, closing };
      },
    );
  } catch {
    return {
      ok: false,
      message: "Could not save the closing on this device. Please try again.",
    };
  }
}
