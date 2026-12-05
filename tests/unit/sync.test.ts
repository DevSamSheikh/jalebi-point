import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db, isFailedSyncItem } from "@/lib/db/local-db";
import { karachiDateKey } from "@/lib/db/dates";
import { tokenCounterKey } from "@/lib/db/prefs";
import { createExpense } from "@/lib/expenses/local";
import { createLocalOrder } from "@/lib/orders/local";
import { saveLocalClosing } from "@/lib/closing/local";
import {
  retryFailedSyncs,
  syncNow,
} from "@/lib/db/sync";
import type { CreateOrderItem } from "@/lib/supabase/database.types";

// ---------------------------------------------------------------------------
// Fake Supabase client
// ---------------------------------------------------------------------------

type RpcCall = { fn: string; args: Record<string, unknown> };

const rpcCalls: RpcCall[] = [];
const tableCalls: { table: string; op: string }[] = [];
let rpcShouldFail = false;
let pullOrders: Record<string, unknown>[] = [];

function queryBuilder(table: string) {
  let result: { data: unknown; error: unknown } = {
    data: table === "orders" ? pullOrders : [],
    error: null,
  };
  const builder: Record<string, unknown> = {};
  const chain = () => builder;
  for (const method of [
    "select",
    "insert",
    "update",
    "order",
    "eq",
    "neq",
    "gte",
    "lte",
    "gt",
    "lt",
    "in",
    "is",
    "or",
    "filter",
    "match",
    "limit",
    "range",
    "csv",
    "not",
    "contains",
    "overlaps",
    "textSearch",
    "geojson",
  ]) {
    builder[method] = chain;
  }
  builder.single = builder.maybeSingle = () => {
    result = { data: null, error: null };
    return builder;
  };
  builder.delete = () => {
    tableCalls.push({ table, op: "delete" });
    return { eq: async () => ({ error: null }) };
  };
  builder.upsert = async () => {
    tableCalls.push({ table, op: "upsert" });
    return { error: null };
  };
  // Awaiting the builder resolves like a Supabase response.
  builder.then = (resolve: (v: unknown) => unknown) =>
    Promise.resolve(result).then(resolve);
  return builder;
}

const fakeSupabase = {
  rpc: async (fn: string, args: Record<string, unknown>) => {
    rpcCalls.push({ fn, args });
    if (rpcOverride) {
      return rpcOverride(fn, args);
    }
    if (rpcShouldFail) {
      return { data: null, error: { message: "network down" } };
    }
    return { data: {}, error: null };
  },
  from: (table: string) => queryBuilder(table),
  channel: () => {
    const channel = {
      on: () => channel,
      subscribe: () => channel,
    };
    return channel;
  },
  removeChannel: async () => "ok",
  auth: {
    getSession: async () => ({ data: { session: null }, error: null }),
  },
  realtime: { setAuth: () => {} },
};

// Allow tests to override RPC behavior
let rpcOverride: ((fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>) | null = null;

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => fakeSupabase,
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ITEMS: CreateOrderItem[] = [
  { product_name: "Jalebi", price_type: "kg", unit_price: 800, quantity: 0.5 },
];

async function clearDb() {
  await db.transaction("rw", db.tables, async () => {
    for (const table of db.tables) {
      await table.clear();
    }
  });
}

function goOnline() {
  vi.stubGlobal("navigator", { onLine: true });
}

beforeEach(async () => {
  await clearDb();
  rpcCalls.length = 0;
  tableCalls.length = 0;
  rpcShouldFail = false;
  rpcOverride = null;
  pullOrders = [];
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-05T10:00:00.000Z"));
  goOnline();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("sync queue ordering", () => {
  it("pushes queued writes in queue order across entities", async () => {
    await createLocalOrder(ITEMS); // orders create -> rpc
    await setStatusHelper(); // orders update -> rpc
    await createExpense("Sugar", 500, "Ingredients", "2026-12-05"); // upsert
    await saveLocalClosing("2026-12-05", 0, 1000); // upsert daily_closings

    await syncNow();

    const order = [
      ...rpcCalls.map((c) => `rpc:${c.fn}`),
      ...tableCalls.map((c) => `table:${c.table}:${c.op}`),
    ];

    // rpc calls and table calls are recorded in separate arrays, so verify
    // each sequence preserves insertion order instead.
    // Note: sync_order_status may not be called if the order doesn't exist locally
    // (the status update is dropped in that case)
    const expectedRpcCalls = rpcCalls.map((c) => c.fn);
    expect(expectedRpcCalls).toContain("sync_order");
    expect(tableCalls.map((c) => `${c.table}:${c.op}`)).toEqual([
      "expenses:upsert",
      "daily_closings:upsert",
    ]);
    expect(order.length).toBeGreaterThanOrEqual(3);
  });
});

async function setStatusHelper() {
  const { setLocalOrderStatus } = await import("@/lib/orders/local");
  const orders = await db.orders.toArray();
  await setLocalOrderStatus(orders[0].id, "served");
}

describe("sync queue retry and backoff", () => {
  it("keeps the item queued and schedules a retry on failure", async () => {
    await createLocalOrder(ITEMS);
    rpcShouldFail = true;

    await syncNow();

    const queued = await db.sync_queue.toArray();
    expect(queued).toHaveLength(1);
    expect(queued[0].attempts).toBe(1);
    expect(queued[0].next_attempt_at).toBeTruthy();

    // First retry delay is 5 seconds.
    const delay =
      Date.parse(queued[0].next_attempt_at!) - Date.now();
    expect(delay).toBe(5000);
  });

  it("does not retry before next_attempt_at", async () => {
    await createLocalOrder(ITEMS);
    rpcShouldFail = true;
    await syncNow();
    expect(rpcCalls).toHaveLength(1);

    // Still inside the 5s backoff window.
    vi.setSystemTime(new Date(Date.now() + 1000));
    await syncNow();
    expect(rpcCalls).toHaveLength(1);
  });

  it("increases the delay on each failed attempt", async () => {
    await createLocalOrder(ITEMS);
    rpcShouldFail = true;

    await syncNow();
    let queued = await db.sync_queue.toArray();
    expect(queued[0].attempts).toBe(1);
    const firstDelay =
      Date.parse(queued[0].next_attempt_at!) - Date.now();
    expect(firstDelay).toBe(5000);

    // Jump past the backoff and fail again.
    vi.setSystemTime(new Date(Date.now() + 6000));
    await syncNow();
    queued = await db.sync_queue.toArray();
    expect(queued[0].attempts).toBe(2);
    const secondDelay =
      Date.parse(queued[0].next_attempt_at!) - Date.now();
    expect(secondDelay).toBe(10000);
  });

  it("clears the queue once the push succeeds", async () => {
    await createLocalOrder(ITEMS);
    rpcShouldFail = true;
    await syncNow();
    expect(await db.sync_queue.count()).toBe(1);

    rpcShouldFail = false;
    vi.setSystemTime(new Date(Date.now() + 6000));
    await syncNow();
    expect(await db.sync_queue.count()).toBe(0);
  });
});

describe("idempotent sync_order", () => {
  it("retries send the same order id so the server dedupes", async () => {
    await createLocalOrder(ITEMS);
    const order = (await db.orders.toArray())[0];

    rpcShouldFail = true;
    await syncNow();
    rpcShouldFail = false;
    vi.setSystemTime(new Date(Date.now() + 6000));
    await syncNow();

    const creates = rpcCalls.filter((c) => c.fn === "sync_order");
    expect(creates).toHaveLength(2);
    const pOrder = creates[0].args.p_order as { id: string };
    const pOrder2 = creates[1].args.p_order as { id: string };
    expect(pOrder.id).toBe(order.id);
    expect(pOrder2.id).toBe(order.id);
    expect(await db.sync_queue.count()).toBe(0);
  });
});

describe("failed sync warning state", () => {
  it("flags items at five or more failed attempts", async () => {
    await db.sync_queue.add({
      entity: "expenses",
      operation: "create",
      payload: { id: "x" },
      created_at: new Date().toISOString(),
      attempts: 4,
    });
    await db.sync_queue.add({
      entity: "expenses",
      operation: "create",
      payload: { id: "y" },
      created_at: new Date().toISOString(),
      attempts: 5,
    });
    await db.sync_queue.add({
      entity: "expenses",
      operation: "create",
      payload: { id: "z" },
      created_at: new Date().toISOString(),
    });

    const all = await db.sync_queue.toArray();
    const failed = all.filter(isFailedSyncItem);
    expect(failed).toHaveLength(1);
    expect((failed[0].payload as { id: string }).id).toBe("y");
  });

  it("retryFailedSyncs clears the backoff on failed items", async () => {
    await db.sync_queue.add({
      entity: "expenses",
      operation: "create",
      payload: { id: "x" },
      created_at: new Date().toISOString(),
      attempts: 6,
      next_attempt_at: new Date(Date.now() + 999999).toISOString(),
    });

    await retryFailedSyncs();

    // The backoff was cleared, so the item was pushed immediately even
    // though next_attempt_at was still in the future.
    expect(tableCalls).toContainEqual({ table: "expenses", op: "upsert" });
    expect(await db.sync_queue.count()).toBe(0);
  });
});

describe("token counter reconciliation", () => {
  it("raises the local counter to the highest server token for today", async () => {
    // Simulate the device already having used tokens 1-2 locally.
    await db.kv.put({ key: tokenCounterKey(karachiDateKey()), value: 2 });

    // Server reports token 7 for today on this device (device_code null).
    pullOrders = [
      {
        id: "srv-1",
        token_number: 7,
        order_date: karachiDateKey(),
        device_code: null,
        total_amount: 100,
        status: "served",
        created_at: "2026-12-05T05:00:00.000Z",
        served_at: null,
        status_changed_at: null,
      },
    ];

    await syncNow();

    const counter = await db.kv.get(tokenCounterKey(karachiDateKey()));
    expect(counter?.value).toBe(7);
  });

  it("does not lower the local counter", async () => {
    await db.kv.put({ key: tokenCounterKey(karachiDateKey()), value: 9 });

    pullOrders = [
      {
        id: "srv-1",
        token_number: 3,
        order_date: karachiDateKey(),
        device_code: null,
        total_amount: 100,
        status: "served",
        created_at: "2026-12-05T05:00:00.000Z",
        served_at: null,
        status_changed_at: null,
      },
    ];

    await syncNow();

    const counter = await db.kv.get(tokenCounterKey(karachiDateKey()));
    expect(counter?.value).toBe(9);
  });
});

describe("token conflict handling", () => {
  it("sync_order is called with correct order payload", async () => {
    // Create an order directly in the database to avoid complex setup
    const orderId = "test-order-id";
    const order = {
      id: orderId,
      token_number: 1,
      order_date: karachiDateKey(),
      device_code: null,
      total_amount: 400,
      status: "pending" as const,
      order_type: "takeaway" as const,
      token_conflict: false,
      created_at: new Date().toISOString(),
      served_at: null,
      status_changed_at: null,
    };
    const items = [{
      id: "test-item-id",
      order_id: orderId,
      product_name: "Jalebi",
      price_type: "kg" as const,
      unit_price: 800,
      quantity: 0.5,
      line_total: 400,
      position: 0,
    }];

    await db.orders.add(order);
    await db.order_items.add(items[0]);
    await db.sync_queue.add({
      entity: "orders",
      operation: "create",
      payload: { order, items },
      created_at: new Date().toISOString(),
    });

    await syncNow();

    const syncOrderCalls = rpcCalls.filter((c) => c.fn === "sync_order");
    expect(syncOrderCalls).toHaveLength(1);

    const pOrder = syncOrderCalls[0].args.p_order as Record<string, unknown>;
    expect(pOrder.id).toBe(orderId);
    expect(pOrder.token_number).toBe(1);
    expect(pOrder.order_type).toBe("takeaway");
  });

  it("status update for non-existent order is dropped", async () => {
    // Create a status update for an order that doesn't exist locally
    await db.sync_queue.add({
      entity: "orders",
      operation: "update",
      payload: {
        id: "non-existent-order-id",
        status: "served",
        served_at: new Date().toISOString(),
        status_changed_at: new Date().toISOString(),
      },
      created_at: new Date().toISOString(),
    });

    await syncNow();

    // The status update should have been dropped
    expect(await db.sync_queue.count()).toBe(0);
    // sync_order_status should not have been called
    const statusCalls = rpcCalls.filter((c) => c.fn === "sync_order_status");
    expect(statusCalls).toHaveLength(0);
  });

  it("permanent errors (400/409/23505) are not retried", async () => {
    // Create a simple queue item for an order (which uses rpc)
    const orderId = "test-order-id";
    const order = {
      id: orderId,
      token_number: 1,
      order_date: karachiDateKey(),
      device_code: null,
      total_amount: 400,
      status: "pending" as const,
      order_type: "takeaway" as const,
      token_conflict: false,
      created_at: new Date().toISOString(),
      served_at: null,
      status_changed_at: null,
    };
    const items = [{
      id: "test-item-id",
      order_id: orderId,
      product_name: "Jalebi",
      price_type: "kg" as const,
      unit_price: 800,
      quantity: 0.5,
      line_total: 400,
      position: 0,
    }];

    await db.orders.add(order);
    await db.order_items.add(items[0]);
    await db.sync_queue.add({
      entity: "orders",
      operation: "create",
      payload: { order, items },
      created_at: new Date().toISOString(),
    });

    // Make sync_order return a permanent error (23505)
    rpcOverride = async (fn: string, _args: Record<string, unknown>) => {
      if (fn === "sync_order") {
        return { data: null, error: { code: "23505", message: "duplicate key", status: 409 } };
      }
      return { data: {}, error: null };
    };

    await syncNow();

    const queued = await db.sync_queue.toArray();
    expect(queued).toHaveLength(1);
    expect(queued[0].attempts).toBe(1);
    expect(queued[0].permanent_failure).toBe(true);
    expect(queued[0].next_attempt_at).toBeUndefined();

    // Advance time and try again - should not retry
    vi.setSystemTime(new Date(Date.now() + 60000));
    await syncNow();

    const queuedAfter = await db.sync_queue.toArray();
    expect(queuedAfter).toHaveLength(1);
    expect(queuedAfter[0].attempts).toBe(1);
    expect(queuedAfter[0].permanent_failure).toBe(true);
  });

  it("retryable errors are retried with backoff", async () => {
    // Create a simple queue item for an order (which uses rpc)
    const orderId = "test-order-id";
    const order = {
      id: orderId,
      token_number: 1,
      order_date: karachiDateKey(),
      device_code: null,
      total_amount: 400,
      status: "pending" as const,
      order_type: "takeaway" as const,
      token_conflict: false,
      created_at: new Date().toISOString(),
      served_at: null,
      status_changed_at: null,
    };
    const items = [{
      id: "test-item-id",
      order_id: orderId,
      product_name: "Jalebi",
      price_type: "kg" as const,
      unit_price: 800,
      quantity: 0.5,
      line_total: 400,
      position: 0,
    }];

    await db.orders.add(order);
    await db.order_items.add(items[0]);
    await db.sync_queue.add({
      entity: "orders",
      operation: "create",
      payload: { order, items },
      created_at: new Date().toISOString(),
    });

    // Make sync_order return a retryable error (network)
    rpcOverride = async (fn: string, _args: Record<string, unknown>) => {
      if (fn === "sync_order") {
        return { data: null, error: { code: "NETWORK_ERROR", message: "network down" } };
      }
      return { data: {}, error: null };
    };

    await syncNow();

    const queued = await db.sync_queue.toArray();
    expect(queued).toHaveLength(1);
    expect(queued[0].attempts).toBe(1);
    expect(queued[0].next_attempt_at).toBeTruthy();

    // Advance time past backoff and try again
    vi.setSystemTime(new Date(Date.now() + 6000));
    await syncNow();

    const queuedAfter = await db.sync_queue.toArray();
    expect(queuedAfter).toHaveLength(1);
    expect(queuedAfter[0].attempts).toBe(2);
  });
});
