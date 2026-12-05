import { describe, expect, it } from "vitest";

import {
  compareOrders,
  sortOrders,
  type OrderSortFields,
} from "@/lib/orders/sort";

function order(
  id: string,
  createdAt: string,
  sortSeq?: number,
): OrderSortFields {
  return { id, created_at: createdAt, sort_seq: sortSeq };
}

describe("compareOrders / sortOrders", () => {
  it("puts the newest token on top and the oldest at the bottom", () => {
    const sorted = sortOrders([
      order("c", "2026-12-05T10:00:02.000Z"),
      order("a", "2026-12-05T10:00:00.000Z"),
      order("b", "2026-12-05T10:00:01.000Z"),
    ]);

    expect(sorted.map((o) => o.id)).toEqual(["c", "b", "a"]);
  });

  it("uses millisecond precision inside the same second", () => {
    const sorted = sortOrders([
      order("early", "2026-12-05T10:00:00.100Z"),
      order("late", "2026-12-05T10:00:00.900Z"),
    ]);

    expect(sorted.map((o) => o.id)).toEqual(["late", "early"]);
  });

  it("orders two devices that created tokens in the same second deterministically", () => {
    // Device A and device B both stamped 10:00:00.250Z; neither has a
    // device-local sequence number once pulled from the server.
    const a = order("uuid-a", "2026-12-05T10:00:00.250Z");
    const b = order("uuid-b", "2026-12-05T10:00:00.250Z");

    const sorted = sortOrders([a, b]);
    expect(sorted.map((o) => o.id)).toEqual(["uuid-a", "uuid-b"]);

    // Re-sorting the reversed input gives the identical order: a sync or
    // reload can never reshuffle the list.
    expect(sortOrders([b, a]).map((o) => o.id)).toEqual(["uuid-a", "uuid-b"]);
  });

  it("breaks same-millisecond ties with the local sequence number", () => {
    const sorted = sortOrders([
      order("first", "2026-12-05T10:00:00.000Z", 1),
      order("second", "2026-12-05T10:00:00.000Z", 2),
      order("third", "2026-12-05T10:00:00.000Z", 3),
    ]);

    expect(sorted.map((o) => o.id)).toEqual(["third", "second", "first"]);
  });

  it("never moves a card when its status changes", () => {
    const orders = [
      { ...order("t1", "2026-12-05T09:00:00.000Z", 1), status: "pending" },
      { ...order("t2", "2026-12-05T09:00:01.000Z", 2), status: "pending" },
      { ...order("t3", "2026-12-05T09:00:02.000Z", 3), status: "pending" },
    ];

    const before = sortOrders(orders).map((o) => o.id);

    // Mark the middle order served: status is not a sort field.
    const after = sortOrders(
      orders.map((o) => (o.id === "t2" ? { ...o, status: "served" } : o)),
    ).map((o) => o.id);

    expect(after).toEqual(before);
    expect(after).toEqual(["t3", "t2", "t1"]);
  });

  it("never moves a card when sync rewrites created_at formatting", () => {
    // The same instant written by the device ("…Z") and returned by
    // Postgres ("…+00:00") must compare equal, leaving seq/id to decide.
    const local = order("x", "2026-12-05T10:00:00.123Z", 7);
    const server = order("x", "2026-12-05T10:00:00.123+00:00", 7);

    expect(compareOrders(local, server)).toBe(0);
    expect(compareOrders(server, local)).toBe(0);
  });

  it("does not sort by token label or updated_at", () => {
    // Token T-10 was created before T-2 on a two-device day; created_at,
    // not the label, decides the position.
    const sorted = sortOrders([
      { ...order("t2", "2026-12-05T11:00:00.000Z"), token_number: 2 },
      { ...order("t10", "2026-12-05T10:00:00.000Z"), token_number: 10 },
    ]);

    expect(sorted.map((o) => o.id)).toEqual(["t2", "t10"]);
  });
});
