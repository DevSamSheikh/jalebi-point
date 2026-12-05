"use client";

import { db } from "@/lib/db/local-db";
import { newId } from "@/lib/orders/local";
import { round2 } from "@/lib/orders/format";
import type { Expense } from "@/lib/supabase/database.types";

const MAX_AMOUNT = 9_999_999_999.99;
const MAX_TITLE_LENGTH = 100;
const MAX_CATEGORY_LENGTH = 50;

export type ExpenseResult =
  | { ok: true; expense: Expense }
  | { ok: false; message: string };

type ExpenseDraft = {
  title: string;
  amount: number;
  category: string;
  expense_date: string;
};

function validateExpense(
  title: string,
  amount: number,
  category: string,
  expenseDate: string,
): ExpenseDraft | { error: string } {
  const trimmedTitle = title.trim();

  if (!trimmedTitle || trimmedTitle.length > MAX_TITLE_LENGTH) {
    return { error: "Title must be between 1 and 100 characters." };
  }

  const trimmedCategory = category.trim();

  if (!trimmedCategory || trimmedCategory.length > MAX_CATEGORY_LENGTH) {
    return { error: "Category must be between 1 and 50 characters." };
  }

  const parsedAmount = Number(amount);

  if (
    !Number.isFinite(parsedAmount) ||
    parsedAmount <= 0 ||
    parsedAmount > MAX_AMOUNT
  ) {
    return { error: "Amount must be greater than 0." };
  }

  const parsedDate = new Date(expenseDate);

  if (isNaN(parsedDate.getTime())) {
    return { error: "Invalid date." };
  }

  return {
    title: trimmedTitle,
    amount: round2(parsedAmount),
    category: trimmedCategory,
    expense_date: parsedDate.toISOString().split("T")[0],
  };
}

/** Saves a new expense in Dexie and queues it for sync. */
export async function createExpense(
  title: string,
  amount: number,
  category: string,
  expenseDate: string,
): Promise<ExpenseResult> {
  const draft = validateExpense(title, amount, category, expenseDate);

  if ("error" in draft) {
    return { ok: false, message: draft.error };
  }

  const expense: Expense = {
    id: newId(),
    ...draft,
    created_at: new Date().toISOString(),
  };

  try {
    await db.transaction("rw", [db.expenses, db.sync_queue], async () => {
      await db.expenses.add(expense);
      await db.sync_queue.add({
        entity: "expenses",
        operation: "create",
        payload: expense,
        created_at: expense.created_at,
      });
    });
  } catch {
    return {
      ok: false,
      message: "Could not save the expense on this device. Please try again.",
    };
  }

  return { ok: true, expense };
}

/** Updates an expense in Dexie and queues the full row for sync. */
export async function updateExpense(
  id: string,
  title: string,
  amount: number,
  category: string,
  expenseDate: string,
): Promise<ExpenseResult> {
  const draft = validateExpense(title, amount, category, expenseDate);

  if ("error" in draft) {
    return { ok: false, message: draft.error };
  }

  const existing = await db.expenses.get(id);

  if (!existing) {
    return {
      ok: false,
      message: "Could not find this expense on this device.",
    };
  }

  const expense: Expense = { ...existing, ...draft };

  try {
    await db.transaction("rw", [db.expenses, db.sync_queue], async () => {
      await db.expenses.put(expense);
      await db.sync_queue.add({
        entity: "expenses",
        operation: "update",
        payload: expense,
        created_at: new Date().toISOString(),
      });
    });
  } catch {
    return {
      ok: false,
      message: "Could not update the expense on this device. Please try again.",
    };
  }

  return { ok: true, expense };
}

/** Deletes an expense locally and queues the delete for sync. */
export async function deleteExpense(id: string): Promise<ExpenseResult> {
  const existing = await db.expenses.get(id);

  try {
    await db.transaction("rw", [db.expenses, db.sync_queue], async () => {
      await db.expenses.delete(id);
      await db.sync_queue.add({
        entity: "expenses",
        operation: "delete",
        payload: { id },
        created_at: new Date().toISOString(),
      });
    });
  } catch {
    return {
      ok: false,
      message: "Could not delete the expense on this device. Please try again.",
    };
  }

  return { ok: true, expense: existing ?? (null as unknown as Expense) };
}
