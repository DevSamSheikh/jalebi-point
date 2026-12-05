import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@/lib/db/local-db";
import {
  createExpense,
  deleteExpense,
  updateExpense,
} from "@/lib/expenses/local";

async function clearDb() {
  await db.transaction("rw", db.tables, async () => {
    for (const table of db.tables) {
      await table.clear();
    }
  });
}

beforeEach(clearDb);

describe("createExpense", () => {
  it("saves the expense and queues a create", async () => {
    const result = await createExpense(
      "Sugar purchase",
      1500.5,
      "Ingredients",
      "2026-12-05",
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.expense.title).toBe("Sugar purchase");
      expect(result.expense.amount).toBe(1500.5);
      expect(result.expense.expense_date).toBe("2026-12-05");
    }

    const queued = await db.sync_queue.toArray();
    expect(queued).toHaveLength(1);
    expect(queued[0].entity).toBe("expenses");
    expect(queued[0].operation).toBe("create");
  });

  it("rejects invalid input", async () => {
    expect((await createExpense("", 100, "Gas", "2026-12-05")).ok).toBe(false);
    expect((await createExpense("Gas", 0, "Gas", "2026-12-05")).ok).toBe(false);
    expect((await createExpense("Gas", -5, "Gas", "2026-12-05")).ok).toBe(false);
    expect((await createExpense("Gas", 100, "", "2026-12-05")).ok).toBe(false);
    expect((await createExpense("Gas", 100, "Gas", "not-a-date")).ok).toBe(false);
  });
});

describe("updateExpense / deleteExpense", () => {
  it("updates and queues an upsert of the full row", async () => {
    const created = await createExpense("Sugar", 100, "Ingredients", "2026-12-05");
    if (!created.ok) throw new Error("setup failed");

    const updated = await updateExpense(
      created.expense.id,
      "Sugar (more)",
      250,
      "Ingredients",
      "2026-12-05",
    );
    expect(updated.ok).toBe(true);

    const stored = await db.expenses.get(created.expense.id);
    expect(stored?.title).toBe("Sugar (more)");
    expect(stored?.amount).toBe(250);

    const ops = (await db.sync_queue.toArray()).map((q) => q.operation);
    expect(ops).toEqual(["create", "update"]);
  });

  it("deletes locally and queues a delete", async () => {
    const created = await createExpense("Sugar", 100, "Ingredients", "2026-12-05");
    if (!created.ok) throw new Error("setup failed");

    const deleted = await deleteExpense(created.expense.id);
    expect(deleted.ok).toBe(true);
    expect(await db.expenses.get(created.expense.id)).toBeUndefined();

    const ops = (await db.sync_queue.toArray()).map((q) => q.operation);
    expect(ops).toEqual(["create", "delete"]);
  });
});
