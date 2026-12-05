"use client";

import { createClient } from "@/lib/supabase/client";

import { recentStartKey } from "./dates";
import { db } from "./local-db";

/** Pulls the local cache up to date from Supabase. */
async function pullFromSupabase() {
  const supabase = createClient();
  const startKey = recentStartKey();

  const [products, settings, orders, expenses, closings] = await Promise.all([
    supabase
      .from("products")
      .select("*")
      .order("is_active", { ascending: false })
      .order("created_at", { ascending: true }),
    supabase.from("settings").select("*").eq("id", 1).maybeSingle(),
    supabase.from("orders").select("*").gte("order_date", startKey),
    supabase
      .from("expenses")
      .select("*")
      .gte("expense_date", startKey)
      .order("expense_date", { ascending: false }),
    supabase
      .from("daily_closings")
      .select("*")
      .gte("closing_date", startKey)
      .order("closing_date", { ascending: false }),
  ]);

  const orderIds = (orders.data ?? []).map((order) => order.id);
  const items = orderIds.length
    ? await supabase.from("order_items").select("*").in("order_id", orderIds)
    : { data: [], error: null };

  await db.transaction(
    "rw",
    [
      db.products,
      db.settings,
      db.orders,
      db.order_items,
      db.expenses,
      db.daily_closings,
    ],
    async () => {
      if (!products.error && products.data) {
        await db.products.clear();
        await db.products.bulkPut(products.data);
      }

      if (!settings.error && settings.data) {
        await db.settings.put(settings.data);
      }

      if (!orders.error && orders.data) {
        await db.orders.clear();
        await db.orders.bulkPut(orders.data);

        if (!items.error && items.data) {
          await db.order_items.clear();
          await db.order_items.bulkPut(items.data);
        }
      }

      if (!expenses.error && expenses.data) {
        await db.expenses.clear();
        await db.expenses.bulkPut(expenses.data);
      }

      // The daily_closings migration may not be applied yet; keep the cache.
      if (!closings.error && closings.data) {
        await db.daily_closings.clear();
        await db.daily_closings.bulkPut(closings.data);
      }
    },
  );
}

let inFlight: Promise<void> | null = null;

/** Runs one sync at a time; resolves even when the network is unavailable. */
export function syncNow() {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return Promise.resolve();
  }

  inFlight ??= pullFromSupabase()
    .catch(() => {
      // Offline, signed out, or Supabase is unreachable: keep the cache.
    })
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
}

let syncTimer: number | null = null;

/** Coalesces bursts of realtime events into one refresh. */
export function scheduleSync(delay = 800) {
  if (typeof window === "undefined") {
    return;
  }

  if (syncTimer !== null) {
    window.clearTimeout(syncTimer);
  }

  syncTimer = window.setTimeout(() => {
    syncTimer = null;
    void syncNow();
  }, delay);
}

const REALTIME_TABLES = [
  "products",
  "settings",
  "orders",
  "order_items",
  "expenses",
  "daily_closings",
] as const;

/** Keeps the cache fresh while the app is open. Returns an unsubscribe function. */
export function subscribeToRealtime() {
  const supabase = createClient();
  const channel = supabase.channel("local-cache-sync");

  for (const table of REALTIME_TABLES) {
    channel.on(
      "postgres_changes",
      { event: "*", schema: "public", table },
      () => scheduleSync(),
    );
  }

  // Grant Realtime the signed-in session; without it RLS sends no events.
  void supabase.auth.getSession().then(({ data }) => {
    if (data.session) {
      supabase.realtime.setAuth(data.session.access_token);
    }
  });

  channel.subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
