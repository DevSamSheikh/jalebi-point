"use client";

import type { SupabaseClient } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/client";
import type {
  DailyClosing,
  Database,
  Expense,
  Order,
  OrderItem,
} from "@/lib/supabase/database.types";

import {
  businessDateKey,
  normalizeDayCutoff,
  recentStartKey,
} from "./dates";
import { db, isFailedSyncItem, type SyncQueueItem } from "./local-db";
import type { CachedOrder } from "@/lib/orders/sort";
import {
  getDayCutoffTime,
  getDeviceCode,
  tokenCounterKey,
  tokenHighWaterKey,
} from "./prefs";

/** The row id a queued write refers to, across payload shapes. */
function queuePayloadId(item: SyncQueueItem): string | undefined {
  const payload = item.payload as {
    id?: unknown;
    order?: { id?: unknown };
  };

  if (typeof payload.id === "string") {
    return payload.id;
  }

  return typeof payload.order?.id === "string" ? payload.order.id : undefined;
}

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

  // Rows still waiting in the queue must survive the refresh: locally created
  // rows the server does not have yet, local edits the server has not seen,
  // and local deletes the server has not applied yet.
  const queued = await db.sync_queue.toArray();

  const queuedOrders = queued.filter((item) => item.entity === "orders");
  const pendingOrderIds = new Set(
    queuedOrders.map(queuePayloadId).filter((id): id is string => !!id),
  );

  // Latest queued status change per order; the server applies the newest
  // timestamp, and we mirror that locally until the push lands.
  const pendingStatusUpdates = new Map<
    string,
    {
      status: Order["status"];
      served_at: string | null;
      status_changed_at: string | null;
    }
  >();
  for (const item of queuedOrders) {
    if (item.operation !== "update") {
      continue;
    }
    const id = queuePayloadId(item);
    const payload = item.payload as {
      status?: Order["status"];
      served_at?: string | null;
      status_changed_at?: string | null;
    };
    if (id && payload.status) {
      pendingStatusUpdates.set(id, {
        status: payload.status,
        served_at: payload.served_at ?? null,
        status_changed_at: payload.status_changed_at ?? null,
      });
    }
  }

  const queuedExpenses = queued.filter((item) => item.entity === "expenses");
  const pendingExpenseIds = new Set(
    queuedExpenses
      .filter((item) => item.operation !== "delete")
      .map(queuePayloadId)
      .filter((id): id is string => !!id),
  );
  const pendingExpenseUpdates = queuedExpenses
    .filter((item) => item.operation === "update")
    .map((item) => item.payload as Expense)
    .filter((row) => typeof row?.id === "string");
  const pendingExpenseDeletes = new Set(
    queuedExpenses
      .filter((item) => item.operation === "delete")
      .map(queuePayloadId)
      .filter((id): id is string => !!id),
  );

  const queuedClosings = queued.filter(
    (item) => item.entity === "daily_closings",
  );
  // Closings are unique per date, so track them by closing_date as well.
  const pendingClosingDates = new Set<string>();
  const pendingClosingRows = queuedClosings
    .filter((item) => item.operation !== "delete")
    .map((item) => item.payload as DailyClosing)
    .filter((row) => typeof row?.closing_date === "string");
  for (const row of pendingClosingRows) {
    pendingClosingDates.add(row.closing_date);
  }
  const pendingClosingDeletes = new Set(
    queuedClosings
      .filter((item) => item.operation === "delete")
      .map(queuePayloadId)
      .filter((id): id is string => !!id),
  );

  const [deviceCode, cachedCutoff] = await Promise.all([
    getDeviceCode(),
    getDayCutoffTime(),
  ]);
  // Prefer the cutoff this pull just fetched: on a fresh install the local
  // cache is still empty and the default would compute the wrong business
  // date for today's counters.
  const dayCutoff = normalizeDayCutoff(
    settings.data?.day_cutoff_time || cachedCutoff,
  );

  // Detect stale sync queue items that reference data no longer on server
  const staleQueueItems: SyncQueueItem[] = [];
  if (!orders.error && orders.data) {
    const serverOrderIds = new Set(orders.data.map((order) => order.id));

    for (const item of queuedOrders) {
      const orderId = queuePayloadId(item);
      if (orderId && !serverOrderIds.has(orderId) && !pendingOrderIds.has(orderId)) {
        // This order is not on server and not pending creation - it's stale
        staleQueueItems.push(item);
      }
    }

    if (staleQueueItems.length > 0) {
      console.warn("Detected stale sync queue items referencing missing server data:", staleQueueItems.length);
      // Store stale items info for UI display
      await db.kv.put({
        key: "stale_sync_items",
        value: staleQueueItems.map((item) => ({
          id: item.id,
          entity: item.entity,
          operation: item.operation,
          orderId: queuePayloadId(item),
        })),
      });
    } else {
      // Clear stale items flag if no longer stale
      await db.kv.delete("stale_sync_items");
    }
  }

  await db.transaction(
    "rw",
    [
      db.products,
      db.settings,
      db.orders,
      db.order_items,
      db.expenses,
      db.daily_closings,
      db.kv,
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
        const serverIds = new Set(orders.data.map((order) => order.id));
        const keepIds = new Set([...serverIds, ...pendingOrderIds]);

        // The list sort must never move an existing card: keep the
        // device-side creation stamp and sequence number this device
        // recorded when the token was generated.
        const localById = new Map(
          (await db.orders.toArray()).map((order) => [
            order.id,
            order as CachedOrder,
          ]),
        );
        await db.orders.bulkPut(
          orders.data.map((row) => {
            const local = localById.get(row.id);
            if (!local) {
              return row;
            }
            return {
              ...row,
              created_at: local.created_at,
              sort_seq: local.sort_seq,
            } as Order;
          }),
        );
        await db.orders.filter((order) => !keepIds.has(order.id)).delete();
        await db.order_items
          .filter((item) => !keepIds.has(item.order_id))
          .delete();

        if (!items.error && items.data) {
          await db.order_items.bulkPut(items.data);
        }

        // Re-apply queued status changes on top of the server state so the
        // local screen matches what this device did until the push lands.
        for (const [orderId, patch] of pendingStatusUpdates) {
          await db.orders.update(orderId, patch);
        }

        // A cleared phone must never repeat a token number: raise the local
        // counter to the highest token the server has for the current
        // business date + this device code.
        const todayKey = businessDateKey(new Date(), dayCutoff);
        const serverMax = orders.data.reduce(
          (max, order) =>
            order.order_date === todayKey &&
            (order.device_code ?? null) === deviceCode
              ? Math.max(max, order.token_number)
              : max,
          0,
        );

        if (serverMax > 0) {
          const key = tokenCounterKey(todayKey, deviceCode);
          const row = await db.kv.get(key);
          const current =
            typeof row?.value === "number" ? row.value : 0;

          if (serverMax > current) {
            await db.kv.put({ key, value: serverMax });
          }
        }

        // The per-date high-water mark tracks the highest number this
        // device has issued today, across every device code it has used,
        // so a code change never restarts the count. A device with no mark
        // (fresh install, cleared data, reinstall) seeds it from the
        // highest token the server has for the business date across ALL
        // device codes — the same seed for every device, so two devices
        // with the same code compute the same next number and clash
        // deterministically. Forward-only, never backward.
        const dateMax = orders.data.reduce(
          (max, order) =>
            order.order_date === todayKey
              ? Math.max(max, order.token_number)
              : max,
          0,
        );
        const highWaterKey = tokenHighWaterKey(todayKey);
        const highWaterRow = await db.kv.get(highWaterKey);
        if (typeof highWaterRow?.value !== "number" && dateMax > 0) {
          await db.kv.put({ key: highWaterKey, value: dateMax });
        }

        // Server data reset (or a genuinely empty day): when neither the
        // server nor this device has any order for the current business
        // date, drop today's counters so numbering restarts cleanly instead
        // of leaving a permanent gap. Pending local orders keep their
        // numbers, so they hold the count down here.
        const ordersToday = await db.orders
          .where("order_date")
          .equals(todayKey)
          .count();
        if (ordersToday === 0) {
          await db.kv
            .where("key")
            .startsWith(`token_counter:${todayKey}:`)
            .delete();
          await db.kv.delete(highWaterKey);
        }
      }

      if (!expenses.error && expenses.data) {
        const serverIds = new Set(expenses.data.map((row) => row.id));

        await db.expenses.bulkPut(expenses.data);
        await db.expenses
          .filter(
            (row) =>
              !serverIds.has(row.id) && !pendingExpenseIds.has(row.id),
          )
          .delete();

        for (const row of pendingExpenseUpdates) {
          await db.expenses.put(row);
        }
        for (const id of pendingExpenseDeletes) {
          await db.expenses.delete(id);
        }
      }

      // The daily_closings migration may not be applied yet; keep the cache.
      if (!closings.error && closings.data) {
        const serverIds = new Set(closings.data.map((row) => row.id));

        await db.daily_closings.bulkPut(closings.data);

        // Re-apply queued closings. They are unique per date, so drop any
        // other local row for the same date before writing the pending one.
        for (const row of pendingClosingRows) {
          await db.daily_closings
            .where("closing_date")
            .equals(row.closing_date)
            .filter((existing) => existing.id !== row.id)
            .delete();
          await db.daily_closings.put(row);
        }
        for (const id of pendingClosingDeletes) {
          await db.daily_closings.delete(id);
        }

        const pendingIds = new Set(pendingClosingRows.map((row) => row.id));
        await db.daily_closings
          .filter(
            (row) =>
              !serverIds.has(row.id) &&
              !pendingIds.has(row.id) &&
              !pendingClosingDates.has(row.closing_date),
          )
          .delete();
      }
    },
  );
}

/** Backoff for a failed queue item: 5s, 10s, 20s ... capped at 10 minutes. */
function retryDelayMs(attempts: number) {
  return Math.min(5_000 * 2 ** Math.min(Math.max(attempts - 1, 0), 10), 600_000);
}

/** Determine if an error is retryable (network, 5xx) or permanent (400, 409, 23505). */
function isRetryableError(error: unknown): boolean {
  if (!error) return false;

  const errorObj = error as { code?: string; message?: string; status?: number; statusCode?: number; details?: string };

  // Network errors or timeouts are retryable
  if (errorObj.code === "NETWORK_ERROR" || errorObj.code === "ECONNREFUSED" || errorObj.code === "ETIMEDOUT") {
    return true;
  }

  // HTTP 5xx errors are retryable
  const status = errorObj.status ?? errorObj.statusCode;
  if (status && status >= 500) {
    return true;
  }

  // HTTP 400, 409, and PostgreSQL 23505 are permanent
  if (status === 400 || status === 409 || errorObj.code === "23505" || errorObj.code === "22023") {
    return false;
  }

  // Check error message for common permanent error patterns
  const message = errorObj.message ?? "";
  if (message.includes("duplicate key") || message.includes("unique constraint")) {
    return false;
  }

  // Default to retryable for unknown errors
  return true;
}

type LooseTable = {
  upsert: (
    values: Record<string, unknown>,
    options?: { onConflict?: string },
  ) => PromiseLike<{ error: unknown }>;
  delete: () => {
    eq: (
      column: string,
      value: unknown,
    ) => PromiseLike<{ error: unknown }>;
  };
};

/** Best-effort push for queue entities other than order creation/status. */
async function pushGenericItem(
  supabase: SupabaseClient<Database>,
  item: SyncQueueItem,
) {
  const table = supabase.from(
    item.entity,
  ) as unknown as LooseTable;

  if (item.operation === "delete") {
    const { error } = await table.delete().eq("id", item.payload.id);
    if (error) throw error;
    return;
  }

  // Closings are unique per date, so they upsert on closing_date; the other
  // entities upsert on their primary key.
  const onConflict =
    item.entity === "daily_closings" ? "closing_date" : undefined;

  const { error } = await table.upsert(item.payload, { onConflict });
  if (error) throw error;
}

/** Pushes queued writes to Supabase in order, one item at a time. */
async function pushQueue() {
  const supabase = createClient();
  const queued = await db.sync_queue.orderBy("id").toArray();

  // Build a set of order IDs that have pending create operations
  const pendingOrderCreates = new Set<string>();
  for (const item of queued) {
    if (item.entity === "orders" && item.operation === "create") {
      const payload = item.payload as { order?: { id?: string } };
      if (payload.order?.id) {
        pendingOrderCreates.add(payload.order.id);
      }
    }
  }

  for (const item of queued) {
    if (item.id === undefined) {
      continue;
    }

    if (
      item.next_attempt_at &&
      Date.parse(item.next_attempt_at) > Date.now()
    ) {
      continue;
    }

    // Skip items with permanent failures
    if (item.permanent_failure) {
      continue;
    }

    try {
      if (item.entity === "orders" && item.operation === "create") {
        const payload = item.payload as {
          order?: Order;
          items?: OrderItem[];
        };

        if (!payload.order || !Array.isArray(payload.items)) {
          throw new Error("Queued order payload is incomplete.");
        }

        const { error } = await supabase.rpc("sync_order", {
          p_order: {
            id: payload.order.id,
            token_number: payload.order.token_number,
            order_date: payload.order.order_date,
            device_code: payload.order.device_code ?? null,
            status: payload.order.status,
            order_type: payload.order.order_type,
            created_at: payload.order.created_at,
            served_at: payload.order.served_at ?? null,
          },
          p_items: payload.items.map((orderItem) => ({
            id: orderItem.id,
            product_name: orderItem.product_name,
            price_type: orderItem.price_type,
            unit_price: orderItem.unit_price,
            quantity: orderItem.quantity,
            position: orderItem.position,
          })),
        });

        if (error) {
          console.error("sync_order failed:", {
            code: error.code,
            message: error.message,
            details: error.details,
            orderId: payload.order.id,
          });
          throw error;
        }

        // Remove from pending creates so status updates can proceed
        pendingOrderCreates.delete(payload.order.id);
      } else if (item.entity === "orders" && item.operation === "update") {
        const payload = item.payload as {
          id?: string;
          status?: Order["status"];
          served_at?: string | null;
          status_changed_at?: string | null;
        };

        if (!payload.id || !payload.status) {
          throw new Error("Queued status payload is incomplete.");
        }

        // Check if the order exists locally
        const localOrder = await db.orders.get(payload.id);
        if (!localOrder) {
          // Order doesn't exist locally - drop the status update
          console.warn("Dropping status update for non-existent order:", payload.id);
          await db.sync_queue.delete(item.id);
          continue;
        }

        // Check if the order has a pending create operation
        if (pendingOrderCreates.has(payload.id)) {
          // Order creation is still pending - skip this status update for now
          // It will be retried after the order is created
          continue;
        }

        const { error } = await supabase.rpc("sync_order_status", {
          p_order_id: payload.id,
          p_status: payload.status,
          p_served_at: payload.served_at ?? null,
          p_changed_at:
            payload.status_changed_at ?? item.created_at,
        });

        if (error) {
          console.error("sync_order_status failed:", {
            code: error.code,
            message: error.message,
            details: error.details,
            orderId: payload.id,
          });
          throw error;
        }
      } else {
        await pushGenericItem(supabase, item);
      }

      await db.sync_queue.delete(item.id);
    } catch (error) {
      const attempts = (item.attempts ?? 0) + 1;
      const retryable = isRetryableError(error);

      if (!retryable) {
        // Permanent error - don't retry, mark as failed
        console.error("Permanent sync error, not retrying:", {
          itemId: item.id,
          entity: item.entity,
          operation: item.operation,
          error: error instanceof Error ? error.message : String(error),
        });
        await db.sync_queue.update(item.id, {
          attempts,
          permanent_failure: true,
          error_message: error instanceof Error ? error.message : String(error),
          next_attempt_at: undefined, // Don't schedule retry
        });
      } else {
        // Retryable error - schedule retry with backoff
        await db.sync_queue.update(item.id, {
          attempts,
          next_attempt_at: new Date(
            Date.now() + retryDelayMs(attempts),
          ).toISOString(),
        });
      }
    }
  }
}

let inFlight: Promise<void> | null = null;
let rerunRequested = false;

/** Runs one sync at a time; resolves even when the network is unavailable. */
export function syncNow() {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return Promise.resolve();
  }

  if (inFlight) {
    // A write landed while syncing; run once more when this pass finishes.
    rerunRequested = true;
    return inFlight;
  }

  inFlight = (async () => {
    do {
      rerunRequested = false;
      // Push first so the pull below returns the freshest server state.
      await pushQueue().catch(() => {
        // Offline or Supabase unreachable: keep the queue for the next run.
      });
      await pullFromSupabase().catch(() => {
        // Offline, signed out, or Supabase is unreachable: keep the cache.
      });
    } while (rerunRequested);
  })().finally(() => {
    inFlight = null;
  });

  return inFlight;
}

/**
 * Clears the backoff on items that failed five or more times and pushes
 * the queue again right away.
 */
export async function retryFailedSyncs() {
  const failed = await db.sync_queue.filter(isFailedSyncItem).toArray();

  for (const item of failed) {
    if (item.id !== undefined) {
      await db.sync_queue.update(item.id, {
        next_attempt_at: undefined,
        permanent_failure: undefined,
        error_message: undefined,
      });
    }
  }

  await syncNow();
}

/** Retries one queued item right away, including permanent failures. */
export async function retrySyncQueueItem(id: number) {
  await db.sync_queue.update(id, {
    next_attempt_at: undefined,
    permanent_failure: undefined,
    error_message: undefined,
  });

  await syncNow();
}

/** Drops one queued item without pushing it (the "Dismiss" action). */
export async function dismissSyncQueueItem(id: number) {
  await db.sync_queue.delete(id);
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
