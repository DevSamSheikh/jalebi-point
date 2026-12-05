import { karachiDateKey } from "./dates";
import { db } from "./local-db";

export const DEVICE_CODE_KEY = "device_code";

/** Key of the daily token counter for one Asia/Karachi date. */
export function tokenCounterKey(dateKey: string = karachiDateKey()) {
  return `token_counter:${dateKey}`;
}

/** The optional device code saved on this device only, or null. */
export async function getDeviceCode(): Promise<string | null> {
  const row = await db.kv.get(DEVICE_CODE_KEY);

  return typeof row?.value === "string" && row.value.trim()
    ? row.value
    : null;
}

/** Saves (or clears) the device code. Stored in Dexie, never sent to Supabase settings. */
export async function setDeviceCode(code: string | null) {
  const value = code?.trim() || null;

  if (value === null) {
    await db.kv.delete(DEVICE_CODE_KEY);
  } else {
    await db.kv.put({ key: DEVICE_CODE_KEY, value });
  }
}
