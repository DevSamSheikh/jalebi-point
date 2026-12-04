"use server";

import { revalidatePath } from "next/cache";

import { round2 } from "@/lib/orders/format";
import { createClient } from "@/lib/supabase/server";
import type { Expense } from "@/lib/supabase/database.types";

const MAX_AMOUNT = 9_999_999_999.99;
const MAX_TITLE_LENGTH = 100;
const MAX_CATEGORY_LENGTH = 50;

export type ExpenseResult =
  | { ok: true; expense: Expense }
  | { ok: false; message: string };

export async function createExpense(
  title: string,
  amount: number,
  category: string,
  expenseDate: string,
): Promise<ExpenseResult> {
  const trimmedTitle = title.trim();

  if (!trimmedTitle || trimmedTitle.length > MAX_TITLE_LENGTH) {
    return {
      ok: false,
      message: "Title must be between 1 and 100 characters.",
    };
  }

  const trimmedCategory = category.trim();

  if (!trimmedCategory || trimmedCategory.length > MAX_CATEGORY_LENGTH) {
    return {
      ok: false,
      message: "Category must be between 1 and 50 characters.",
    };
  }

  const parsedAmount = Number(amount);

  if (!Number.isFinite(parsedAmount) || parsedAmount < 0 || parsedAmount > MAX_AMOUNT) {
    return {
      ok: false,
      message: "Amount must be a valid number between 0 and 9,999,999,999.99.",
    };
  }

  const parsedDate = new Date(expenseDate);

  if (isNaN(parsedDate.getTime())) {
    return {
      ok: false,
      message: "Invalid date.",
    };
  }

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("expenses")
    .insert({
      title: trimmedTitle,
      amount: round2(parsedAmount),
      category: trimmedCategory,
      expense_date: parsedDate.toISOString().split("T")[0],
    })
    .select()
    .single();

  if (error || !data) {
    return {
      ok: false,
      message: "Failed to create expense. Please try again.",
    };
  }

  revalidatePath("/revenue");

  return { ok: true, expense: data };
}

export async function updateExpense(
  id: number,
  title: string,
  amount: number,
  category: string,
  expenseDate: string,
): Promise<ExpenseResult> {
  const trimmedTitle = title.trim();

  if (!trimmedTitle || trimmedTitle.length > MAX_TITLE_LENGTH) {
    return {
      ok: false,
      message: "Title must be between 1 and 100 characters.",
    };
  }

  const trimmedCategory = category.trim();

  if (!trimmedCategory || trimmedCategory.length > MAX_CATEGORY_LENGTH) {
    return {
      ok: false,
      message: "Category must be between 1 and 50 characters.",
    };
  }

  const parsedAmount = Number(amount);

  if (!Number.isFinite(parsedAmount) || parsedAmount < 0 || parsedAmount > MAX_AMOUNT) {
    return {
      ok: false,
      message: "Amount must be a valid number between 0 and 9,999,999,999.99.",
    };
  }

  const parsedDate = new Date(expenseDate);

  if (isNaN(parsedDate.getTime())) {
    return {
      ok: false,
      message: "Invalid date.",
    };
  }

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("expenses")
    .update({
      title: trimmedTitle,
      amount: round2(parsedAmount),
      category: trimmedCategory,
      expense_date: parsedDate.toISOString().split("T")[0],
    })
    .eq("id", id)
    .select()
    .single();

  if (error || !data) {
    return {
      ok: false,
      message: "Failed to update expense. Please try again.",
    };
  }

  revalidatePath("/revenue");

  return { ok: true, expense: data };
}

export async function deleteExpense(id: number): Promise<ExpenseResult> {
  const supabase = await createClient();

  const { error } = await supabase.from("expenses").delete().eq("id", id);

  if (error) {
    return {
      ok: false,
      message: "Failed to delete expense. Please try again.",
    };
  }

  revalidatePath("/revenue");

  return { ok: true, expense: null as unknown as Expense };
}
