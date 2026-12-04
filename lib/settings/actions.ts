"use server";

import { revalidatePath } from "next/cache";

import { karachiDateKey, roundMoney } from "@/lib/orders/format";
import { createClient } from "@/lib/supabase/server";
import type { Settings } from "@/lib/supabase/database.types";

const MAX_SHOP_NAME = 60;
const MAX_CURRENCY_SYMBOL = 5;
const MAX_TOKEN_PREFIX = 6;
const MIN_PASSWORD_LENGTH = 8;

export async function getSettings(): Promise<Settings | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("settings")
    .select("*")
    .eq("id", 1)
    .single();

  if (error) {
    return null;
  }

  return data;
}

export type UpdateSettingsInput = {
  shopName: string;
  currencySymbol: string;
  tokenPrefix: string;
};

export type SettingsActionResult =
  | { ok: true; message: string; settings: Settings }
  | { ok: false; message: string };

export async function updateSettings(
  input: UpdateSettingsInput,
): Promise<SettingsActionResult> {
  const shopName = input.shopName.trim();
  const currencySymbol = input.currencySymbol.trim();
  const tokenPrefix = input.tokenPrefix.trim();

  if (!shopName || shopName.length > MAX_SHOP_NAME) {
    return {
      ok: false,
      message: `Shop name must be between 1 and ${MAX_SHOP_NAME} characters.`,
    };
  }

  if (!currencySymbol || currencySymbol.length > MAX_CURRENCY_SYMBOL) {
    return {
      ok: false,
      message: `Currency symbol must be between 1 and ${MAX_CURRENCY_SYMBOL} characters.`,
    };
  }

  if (tokenPrefix.length > MAX_TOKEN_PREFIX) {
    return {
      ok: false,
      message: `Token prefix can be at most ${MAX_TOKEN_PREFIX} characters.`,
    };
  }

  if (/\s/.test(tokenPrefix)) {
    return { ok: false, message: "Token prefix cannot contain spaces." };
  }

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("settings")
    .update({ shop_name: shopName, currency_symbol: currencySymbol, token_prefix: tokenPrefix })
    .eq("id", 1)
    .select()
    .single();

  if (error || !data) {
    return {
      ok: false,
      message: "Could not save settings. Please try again.",
    };
  }

  revalidatePath("/", "layout");

  return { ok: true, message: "Shop settings saved.", settings: data };
}

export type PasswordActionResult =
  | { ok: true; message: string }
  | { ok: false; message: string };

export async function changeOwnerPassword(
  currentPassword: string,
  newPassword: string,
): Promise<PasswordActionResult> {
  if (!currentPassword) {
    return { ok: false, message: "Enter your current password." };
  }

  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      message: `New password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    };
  }

  if (newPassword === currentPassword) {
    return {
      ok: false,
      message: "New password must be different from the current password.",
    };
  }

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  const email = userData.user?.email;

  if (userError || !email) {
    return {
      ok: false,
      message: "Your session expired. Sign in again and try once more.",
    };
  }

  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email,
    password: currentPassword,
  });

  if (verifyError) {
    return { ok: false, message: "Current password is incorrect." };
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (updateError) {
    return {
      ok: false,
      message: "Could not update the password. Try a stronger password.",
    };
  }

  return { ok: true, message: "Password updated successfully." };
}

export type DailyClosingSummary = {
  dateKey: string;
  totalOrders: number;
  servedOrders: number;
  cancelledOrders: number;
  totalSales: number;
  totalExpenses: number;
  netProfit: number;
};

export async function getDailyClosing(): Promise<DailyClosingSummary> {
  const dateKey = karachiDateKey();
  const supabase = await createClient();

  const [ordersResult, expensesResult] = await Promise.all([
    supabase
      .from("orders")
      .select("status, total_amount")
      .eq("order_date", dateKey),
    supabase
      .from("expenses")
      .select("amount")
      .eq("expense_date", dateKey),
  ]);

  const orders = ordersResult.data ?? [];
  const expenses = expensesResult.data ?? [];

  const totalSales = roundMoney(
    orders
      .filter((order) => order.status !== "cancelled")
      .reduce((sum, order) => sum + order.total_amount, 0),
  );
  const totalExpenses = roundMoney(
    expenses.reduce((sum, expense) => sum + expense.amount, 0),
  );

  return {
    dateKey,
    totalOrders: orders.length,
    servedOrders: orders.filter((order) => order.status === "served").length,
    cancelledOrders: orders.filter((order) => order.status === "cancelled")
      .length,
    totalSales,
    totalExpenses,
    netProfit: totalSales - totalExpenses,
  };
}
