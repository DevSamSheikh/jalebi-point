"use server";

import { revalidatePath } from "next/cache";

import type { Language } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import type { Settings } from "@/lib/supabase/database.types";

const MAX_SHOP_NAME = 60;
const MAX_CURRENCY_SYMBOL = 5;
const MAX_TOKEN_PREFIX = 6;
const MIN_PASSWORD_LENGTH = 8;
const DAY_CUTOFF_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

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

export type LanguageResult = { ok: boolean; message?: string };

/** Stores the chosen UI language on the single settings row. */
export async function updateLanguage(
  language: Language,
): Promise<LanguageResult> {
  if (language !== "en" && language !== "ur") {
    return { ok: false, message: "Unsupported language." };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("settings")
    .update({ language })
    .eq("id", 1);

  if (error) {
    return { ok: false, message: "Could not save the language." };
  }

  return { ok: true };
}

export type UpdateSettingsInput = {
  shopName: string;
  currencySymbol: string;
  tokenPrefix: string;
  dayCutoffTime: string;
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
  const dayCutoffTime = input.dayCutoffTime.trim();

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

  if (!DAY_CUTOFF_PATTERN.test(dayCutoffTime)) {
    return {
      ok: false,
      message: "Business day end time must be a valid HH:MM time.",
    };
  }

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("settings")
    .update({
      shop_name: shopName,
      currency_symbol: currencySymbol,
      token_prefix: tokenPrefix,
      day_cutoff_time: dayCutoffTime,
    })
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

