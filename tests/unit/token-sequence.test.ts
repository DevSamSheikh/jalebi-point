import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/lib/db/local-db";
import { businessDateKey } from "@/lib/db/dates";
import {
  setDeviceCode,
  tokenCounterKey,
  tokenHighWaterKey,
} from "@/lib/db/prefs";
import { createLocalOrder, setLocalOrderStatus } from "@/lib/orders/local";
import { syncNow } from "@/lib/db/sync";
import type {
  CreateOrderItem,
  Order,
  Settings,
} from "@/lib/supabase/database.types";

// ---------------------------------------------------------------------------
// Fake Supabase client (same shape as tests/unit/sync.test.ts)
// ---------------------------------------------------------------------------

type RpcCall = { fn: string; args: Record<string, unknown> };

const rpcCalls: RpcCall[] = [];
let rpcShouldFail = false;
let pullOrders: Record<string, unknown>[] = [];
// Stateful fake server: sync_order appends here, pulls read it back.
let serverOrders: Record<string, unknown>[] = [];
let settingsRow: Settings | null = null;

function queryBuilder(table: string) {
  let result: { data: unknown; error: unknown } = {
    data:
      table === "orders"
        ? [...serverOrders, ...pullOrders]
        : table === "settings"
          ? settingsRow
          : [],
    error: null,
  };
  const builder: Record<string, unknown> = {};
  const chain = () => builder;
  for (const method of [
    "select", "insert", "update", "order", "eq", "neq", "gte", "lte", "gt",
    "lt", "in", "is", "or", "filter", "match", "limit", "range", "csv",
    "not", "contains", "overlaps", "textSearch", "geojson",
  ]) {
    builder[method] = chain;
  }
  builder.single = builder.maybeSingle = () => {
    result = {
      data: table === "settings" ? settingsRow : null,
      error: null,
    };
    return builder;
  };
  builder.delete = () => ({
    eq: async () => ({ error: null }),
  });
  builder.upsert = async () => ({ error: null });
  builder.then = (resolve: (v: unknown) => unknown) =>
    Promise.resolve(result).then(resolve);
  return builder;
}

const fakeSupabase = {
  rpc: async (fn: string, args?: Record<string, unknown>) => {
    rpcCalls.push({ fn, args: args ?? {} });
    if (rpcOverride) {
      return rpcOverride(fn, args ?? {});
    }
    if (rpcShouldFail) {
      return { data: null, error: { message: "network down" } };
    }
    if (fn === "sync_order") {
      const pOrder = args?.p_order as Partial<Order> | undefined;
      if (pOrder?.id) {
        serverOrders = serverOrders.filter((o) => o.id !== pOrder.id);
        serverOrders.push({
          id: pOrder.id,
          token_number: pOrder.token_number,
          order_date: pOrder.order_date,
          device_code: pOrder.device_code ?? null,
          total_amount: 1,
          status: pOrder.status ?? "pending",
          order_type: pOrder.order_type ?? "takeaway",
          token_conflict: false,
          created_at: pOrder.created_at,
          served_at: pOrder.served_at ?? null,
          status_changed_at: null,
        });
      }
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

let rpcOverride:
  | ((fn: string, args?: Record<string, unknown>) => Promise<{
      data: unknown;
      error: unknown;
    }>)
  | null = null;

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => fakeSupabase,
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ITEMS: CreateOrderItem[] = [
  { product_name: "Jalebi", price_type: "kg", unit_price: 800, quantity: 0.5 },
];

const ITEMS_PLATE: CreateOrderItem[] = [
  {
    product_name: "Gulab Jamun",
    price_type: "plate",
    unit_price: 150,
    quantity: 1,
  },
];

async function clearDb() {
  await db.transaction("rw", db.tables, async () => {
    for (const table of db.tables) {
      await table.clear();
    }
  });
}

async function setDayCutoff(cutoff: string) {
  settingsRow = {
    id: 1,
    shop_name: "Jalebi Point",
    currency_symbol: "Rs",
    token_prefix: "T-",
    language: "en",
    day_cutoff_time: cutoff,
  } as Settings;
  await db.settings.put(settingsRow);
}

function goOffline() {
  vi.stubGlobal("navigator", { onLine: false });
}
function goOnline() {
  vi.stubGlobal("navigator", { onLine: true });
}

async function tokenNumbers() {
  const orders = await db.orders.orderBy("created_at").toArray();
  return orders.map((order) => order.token_number);
}

beforeEach(async () => {
  await clearDb();
  settingsRow = null;
  rpcCalls.length = 0;
  rpcShouldFail = false;
  rpcOverride = null;
  pullOrders = [];
  serverOrders = [];
  await setDayCutoff("00:00");
  vi.useFakeTimers({ toFake: ["Date"] });
  // 2026-12-05 10:00 UTC = 15:00 Asia/Karachi on 2026-12-05
  vi.setSystemTime(new Date("2026-12-05T10:00:00.000Z"));
  goOnline();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// Online, one device
// ---------------------------------------------------------------------------

describe("online single device", () => {
  it("numbers 20 tokens 1 to 20 in creation order", async () => {
    for (let i = 0; i < 20; i++) {
      // Distinct created_at per order so creation order is observable.
      vi.setSystemTime(new Date(Date.now() + 1000));
      const result = await createLocalOrder(
        i % 2 === 0 ? ITEMS : ITEMS_PLATE,
      );
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.order.token_number).toBe(i + 1);
      }
    }

    expect(await tokenNumbers()).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
    const queue = await db.sync_queue.toArray();
    expect(queue).toHaveLength(20);
  });

  it("ten simultaneous creations get ten different numbers in order", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () => createLocalOrder(ITEMS)),
    );

    expect(results.every((r) => r.ok)).toBe(true);
    const numbers = results
      .filter((r): r is Extract<typeof r, { ok: true }> => r.ok)
      .map((r) => r.order.token_number)
      .sort((a, b) => a - b);
    expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
});

// ---------------------------------------------------------------------------
// Offline continuity
// ---------------------------------------------------------------------------

describe("offline continuity", () => {
  it("keeps counting across reloads and syncs without gaps or renumbering", async () => {
    // One online order so the device has local data, then sync it.
    await createLocalOrder(ITEMS);
    await syncNow();
    expect(await db.sync_queue.count()).toBe(0);
    rpcCalls.length = 0;

    goOffline();
    for (let i = 0; i < 10; i++) {
      const result = await createLocalOrder(ITEMS);
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.order.token_number).toBe(i + 2);
    }
    // "Reload the app": the Dexie store persists, nothing else changes.
    for (let i = 0; i < 5; i++) {
      const result = await createLocalOrder(ITEMS);
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.order.token_number).toBe(i + 12);
    }

    const beforeSync = await db.orders.orderBy("created_at").toArray();
    const beforeIds = new Map(beforeSync.map((o) => [o.id, o.token_number]));

    goOnline();
    await syncNow();

    const creates = rpcCalls.filter((c) => c.fn === "sync_order");
    expect(creates).toHaveLength(15);
    const pushedNumbers = creates.map(
      (c) => (c.args.p_order as { token_number: number }).token_number,
    );
    expect(pushedNumbers).toEqual(Array.from({ length: 15 }, (_, i) => i + 2));

    // Sync never renumbers: every local order kept its number and id.
    const after = await db.orders.toArray();
    for (const order of after) {
      expect(order.token_number).toBe(beforeIds.get(order.id));
    }
    expect(await db.sync_queue.count()).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Failed save must not burn a number
// ---------------------------------------------------------------------------

describe("atomic number allocation", () => {
  it("a failed order save does not consume a token number", async () => {
    const addSpy = vi
      .spyOn(db.orders, "add")
      .mockRejectedValueOnce(new Error("disk full"));

    const failed = await createLocalOrder(ITEMS);
    expect(failed.ok).toBe(false);
    addSpy.mockRestore();

    expect(await db.orders.count()).toBe(0);
    expect(await db.sync_queue.count()).toBe(0);
    const counter = await db.kv.get(
      tokenCounterKey(businessDateKey(new Date(), "00:00"), null),
    );
    expect(counter).toBeUndefined();

    const retry = await createLocalOrder(ITEMS);
    expect(retry.ok && retry.order.token_number).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Cancelled orders keep their number
// ---------------------------------------------------------------------------

describe("cancelled orders", () => {
  it("a cancelled token number is never reused", async () => {
    const first = await createLocalOrder(ITEMS);
    const second = await createLocalOrder(ITEMS_PLATE);
    if (!first.ok || !second.ok) throw new Error("setup failed");

    await setLocalOrderStatus(first.order.id, "cancelled");
    const third = await createLocalOrder(ITEMS);

    expect(third.ok && third.order.token_number).toBe(3);
    const cancelled = await db.orders.get(first.order.id);
    expect(cancelled?.status).toBe("cancelled");
    expect(cancelled?.token_number).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Business date / cutoff boundaries
// ---------------------------------------------------------------------------

describe("business date boundaries", () => {
  it("04:00 cutoff: 03:59 stays on the old day, 04:00 starts the new one", async () => {
    await setDayCutoff("04:00");

    // 2026-12-05 22:59:59 UTC = 03:59:59 PKT on Dec 6 -> business date Dec 5.
    vi.setSystemTime(new Date("2026-12-05T22:59:59.000Z"));
    const before = await createLocalOrder(ITEMS);
    expect(before.ok && before.order.order_date).toBe("2026-12-05");
    expect(before.ok && before.order.token_number).toBe(1);

    // 2026-12-05 23:00:00 UTC = 04:00:00 PKT on Dec 6 -> business date Dec 6.
    vi.setSystemTime(new Date("2026-12-05T23:00:00.000Z"));
    const after = await createLocalOrder(ITEMS);
    expect(after.ok && after.order.order_date).toBe("2026-12-06");
    expect(after.ok && after.order.token_number).toBe(1);
  });

  it("00:00 cutoff behaves like the Karachi calendar date", async () => {
    await setDayCutoff("00:00");

    // 2026-12-05 18:59:59 UTC = 23:59:59 PKT Dec 5.
    vi.setSystemTime(new Date("2026-12-05T18:59:59.000Z"));
    const before = await createLocalOrder(ITEMS);
    expect(before.ok && before.order.order_date).toBe("2026-12-05");

    // 2026-12-05 19:00:00 UTC = 00:00:00 PKT Dec 6.
    vi.setSystemTime(new Date("2026-12-05T19:00:00.000Z"));
    const after = await createLocalOrder(ITEMS);
    expect(after.ok && after.order.order_date).toBe("2026-12-06");
  });

  it("02:30 cutoff: exact boundary at 02:30 PKT", async () => {
    await setDayCutoff("02:30");

    // 2026-12-05 21:29:59 UTC = 02:29:59 PKT Dec 6 -> business date Dec 5.
    vi.setSystemTime(new Date("2026-12-05T21:29:59.000Z"));
    const before = await createLocalOrder(ITEMS);
    expect(before.ok && before.order.order_date).toBe("2026-12-05");

    // 2026-12-05 21:30:00 UTC = 02:30:00 PKT Dec 6 -> business date Dec 6.
    vi.setSystemTime(new Date("2026-12-05T21:30:00.000Z"));
    const after = await createLocalOrder(ITEMS);
    expect(after.ok && after.order.order_date).toBe("2026-12-06");
  });

  it("an order created before the cutoff keeps its order_date when synced after", async () => {
    await setDayCutoff("04:00");

    // 2026-12-05 21:30:00 UTC = 02:30 PKT Dec 6 -> business date Dec 5.
    vi.setSystemTime(new Date("2026-12-05T21:30:00.000Z"));
    const created = await createLocalOrder(ITEMS);
    if (!created.ok) throw new Error("setup failed");
    expect(created.order.order_date).toBe("2026-12-05");

    // The device stays offline past the cutoff, then syncs hours later.
    vi.setSystemTime(new Date("2026-12-06T05:00:00.000Z")); // 10:00 PKT Dec 6
    await syncNow();

    const pushed = rpcCalls.find((c) => c.fn === "sync_order");
    expect(
      (pushed?.args.p_order as { order_date?: string }).order_date,
    ).toBe("2026-12-05");

    const stored = await db.orders.get(created.order.id);
    expect(stored?.order_date).toBe("2026-12-05");
  });

  it("the phone timezone never affects the business date", async () => {
    await setDayCutoff("00:00");

    // 2026-12-05 20:30 UTC = 01:30 PKT Dec 6, but still Dec 5 in US timezones.
    vi.setSystemTime(new Date("2026-12-05T20:30:00.000Z"));
    const result = await createLocalOrder(ITEMS);
    expect(result.ok && result.order.order_date).toBe("2026-12-06");
    // created_at stays a UTC instant.
    expect(result.ok && result.order.created_at).toBe(
      "2026-12-05T20:30:00.000Z",
    );
  });
});

// ---------------------------------------------------------------------------
// Cutoff changed mid-day
// ---------------------------------------------------------------------------

describe("cutoff change mid-day", () => {
  it("orders keep their order_date and the new cutoff applies to new orders", async () => {
    await setDayCutoff("04:00");

    // 2026-12-05 21:30 UTC = 02:30 PKT Dec 6 -> business date Dec 5.
    vi.setSystemTime(new Date("2026-12-05T21:30:00.000Z"));
    const before = await createLocalOrder(ITEMS);
    if (!before.ok) throw new Error("setup failed");
    expect(before.order.order_date).toBe("2026-12-05");
    expect(before.order.token_number).toBe(1);

    // Owner changes the cutoff to midnight mid-day.
    await setDayCutoff("00:00");

    // Same instant now belongs to business date Dec 6 -> new count from 1.
    const after = await createLocalOrder(ITEMS_PLATE);
    expect(after.ok && after.order.order_date).toBe("2026-12-06");
    expect(after.ok && after.order.token_number).toBe(1);

    // The earlier order is untouched.
    const stored = await db.orders.get(before.order.id);
    expect(stored?.order_date).toBe("2026-12-05");
    expect(stored?.token_number).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Device code transitions
// ---------------------------------------------------------------------------

describe("device code transitions", () => {
  it("empty -> A -> B -> empty continues one count, never restarting", async () => {
    const codes: (string | null)[] = [null, "A", "B", null];
    const expected: number[] = [];

    for (const code of codes) {
      await setDeviceCode(code);
      const result = await createLocalOrder(ITEMS);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expected.push(result.order.token_number);
        expect(result.order.device_code).toBe(code);
      }
    }

    expect(expected).toEqual([1, 2, 3, 4]);
  });

  it("setting the code works the same while offline", async () => {
    await createLocalOrder(ITEMS); // token 1, gives the device local data

    goOffline();
    await setDeviceCode("A");
    const result = await createLocalOrder(ITEMS_PLATE);
    expect(result.ok && result.order.token_number).toBe(2);
    expect(result.ok && result.order.device_code).toBe("A");
  });

  it("changing the code online continues from the server-known count", async () => {
    await setDeviceCode("A");
    await createLocalOrder(ITEMS); // token 1 code A
    await syncNow();

    // Server also shows a token 7 under code B from another device; this
    // device's own count must not jump because of it.
    pullOrders = [
      ...(pullOrders ?? []),
      {
        id: "other-device-order",
        token_number: 7,
        order_date: businessDateKey(new Date(), "00:00"),
        device_code: "B",
        total_amount: 100,
        status: "served",
        order_type: "takeaway",
        token_conflict: false,
        created_at: "2026-12-05T05:00:00.000Z",
        served_at: null,
        status_changed_at: null,
      },
    ];
    await syncNow();

    await setDeviceCode("C");
    const result = await createLocalOrder(ITEMS_PLATE);
    // This device issued 1 so far -> next is 2, not 8.
    expect(result.ok && result.order.token_number).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// Offline with no local data
// ---------------------------------------------------------------------------

describe("offline with no local data", () => {
  it("warns instead of guessing a token number", async () => {
    goOffline();
    const result = await createLocalOrder(ITEMS);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toMatch(/offline/i);
    }
    expect(await db.orders.count()).toBe(0);
  });

  it("once the device has local data, offline numbering continues", async () => {
    await createLocalOrder(ITEMS); // token 1 online

    goOffline();
    const result = await createLocalOrder(ITEMS_PLATE);
    expect(result.ok && result.order.token_number).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// Recovery: reinstall / cleared data / server reset
// ---------------------------------------------------------------------------

describe("counter recovery", () => {
  it("a wiped device recovers from the server high-water mark", async () => {
    await setDeviceCode("A");
    // Server already has tokens 1-5 for today under code A.
    const orderDate = businessDateKey(new Date(), "00:00");
    pullOrders = [5, 4, 3, 2, 1].map((n) => ({
      id: `srv-${n}`,
      token_number: n,
      order_date: orderDate,
      device_code: "A",
      total_amount: 100,
      status: "served",
      order_type: "takeaway",
      token_conflict: false,
      created_at: `2026-12-05T0${n}:00:00.000Z`,
      served_at: null,
      status_changed_at: null,
    }));

    // Simulate reinstall: everything local is gone, then first sync.
    await clearDb();
    await setDayCutoff("00:00");
    await setDeviceCode("A");
    await syncNow();

    const result = await createLocalOrder(ITEMS);
    expect(result.ok && result.order.token_number).toBe(6);
    expect(
      (await db.kv.get(tokenHighWaterKey(orderDate)))?.value,
    ).toBe(6);
  });

  it("a wiped device seeds from the highest number across all device codes", async () => {
    const orderDate = businessDateKey(new Date(), "00:00");
    const mkOrder = (n: number, code: string | null, id: string) => ({
      id,
      token_number: n,
      order_date: orderDate,
      device_code: code,
      total_amount: 100,
      status: "served",
      order_type: "takeaway",
      token_conflict: false,
      created_at: `2026-12-05T0${n}:00:00.000Z`,
      served_at: null,
      status_changed_at: null,
    });
    // Code A reached 5, code B reached 9 on the same business date.
    pullOrders = [
      ...[5, 4, 3, 2, 1].map((n) => mkOrder(n, "A", `srv-a-${n}`)),
      ...[9, 8, 7, 6].map((n) => mkOrder(n, "B", `srv-b-${n}`)),
    ];

    await clearDb();
    await setDayCutoff("00:00");
    await setDeviceCode("A");
    await syncNow();

    // Recovery continues the business date's high-water mark, not just
    // this code's — the same seed every device computes, so same-code
    // devices clash deterministically instead of guessing differently.
    const result = await createLocalOrder(ITEMS);
    expect(result.ok && result.order.token_number).toBe(10);
  });

  it("the counter never moves backward when the server is behind", async () => {
    await createLocalOrder(ITEMS);
    await createLocalOrder(ITEMS); // tokens 1, 2

    // Server only knows token 1 (the second order is still in flight).
    const orders = await db.orders.orderBy("created_at").toArray();
    serverOrders = [
      {
        id: orders[0].id,
        token_number: orders[0].token_number,
        order_date: orders[0].order_date,
        device_code: orders[0].device_code,
        total_amount: 1,
        status: "served",
        order_type: "takeaway",
        token_conflict: false,
        created_at: orders[0].created_at,
        served_at: null,
        status_changed_at: null,
      },
    ];

    await syncNow();

    const result = await createLocalOrder(ITEMS_PLATE);
    expect(result.ok && result.order.token_number).toBe(3);
  });

  it("a server reset restarts numbering cleanly instead of leaving a gap", async () => {
    await createLocalOrder(ITEMS);
    await createLocalOrder(ITEMS_PLATE); // tokens 1, 2
    await syncNow();
    expect(await db.orders.count()).toBe(2);
    expect(serverOrders).toHaveLength(2);

    // Server data is wiped: the pull returns nothing for today.
    serverOrders = [];
    pullOrders = [];
    await syncNow();

    // Local copies of the wiped orders are dropped and today's counters
    // are cleared, so the next token restarts at 1 with no permanent gap.
    expect(await db.orders.count()).toBe(0);
    const result = await createLocalOrder(ITEMS);
    expect(result.ok && result.order.token_number).toBe(1);
  });

  it("a queued offline order keeps its number through a server reset", async () => {
    await createLocalOrder(ITEMS); // token 1
    await syncNow();
    expect(serverOrders).toHaveLength(1);

    goOffline();
    await createLocalOrder(ITEMS_PLATE); // token 2, still queued
    goOnline();

    // Server wiped before this device synced; the queued order still pushes.
    serverOrders = [];
    pullOrders = [];
    await syncNow();

    const orders = await db.orders.toArray();
    expect(orders).toHaveLength(1);
    expect(orders[0].token_number).toBe(2);

    // The counter survived (token 2 still exists locally), so the next
    // token continues at 3 — no reuse, no restart.
    const next = await createLocalOrder(ITEMS);
    expect(next.ok && next.order.token_number).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// Token conflicts
// ---------------------------------------------------------------------------

describe("token conflicts", () => {
  it("local orders are never self-flagged; the flag only comes from the server", async () => {
    const result = await createLocalOrder(ITEMS);
    expect(result.ok && result.order.token_conflict).toBe(false);

    // A pulled server order with the same (date, code, number) but a
    // different id arrives flagged by the server.
    const orderDate = businessDateKey(new Date(), "00:00");
    pullOrders = [
      {
        id: "clashing-order",
        token_number: 1,
        order_date: orderDate,
        device_code: null,
        total_amount: 999,
        status: "pending",
        order_type: "takeaway",
        token_conflict: true,
        created_at: "2026-12-05T09:00:00.000Z",
        served_at: null,
        status_changed_at: null,
      },
    ];
    await syncNow();

    const pulled = await db.orders.get("clashing-order");
    expect(pulled?.token_conflict).toBe(true);
    // The local order is still there, unrenumbered, nothing lost.
    const local = await db.orders.where("id").notEqual("clashing-order").toArray();
    expect(local).toHaveLength(1);
    expect(local[0].token_number).toBe(1);
    expect(local[0].token_conflict).toBe(false);
  });
});
