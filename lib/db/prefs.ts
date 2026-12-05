import { karachiDateKey } from "./dates";
import { db } from "./local-db";

export const DEVICE_CODE_KEY = "device_code";
export const PRINT_PREFS_KEY = "print_prefs";

export type PaperWidth = "58mm" | "80mm";

export type PrintPrefs = {
  /** Print the receipt automatically after a token is generated. */
  autoPrint: boolean;
  /** Print the customer copy of the receipt. */
  customerCopy: boolean;
  /** Print the packing copy of the receipt. */
  packingCopy: boolean;
  /** Thermal paper width this device prints on. */
  paperWidth: PaperWidth;
};

export const DEFAULT_PRINT_PREFS: PrintPrefs = {
  autoPrint: true,
  customerCopy: true,
  packingCopy: true,
  paperWidth: "80mm",
};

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

/** The receipt printer preferences saved on this device only. */
export async function getPrintPrefs(): Promise<PrintPrefs> {
  const row = await db.kv.get(PRINT_PREFS_KEY);
  const stored =
    row?.value && typeof row.value === "object"
      ? (row.value as Partial<PrintPrefs>)
      : {};

  return { ...DEFAULT_PRINT_PREFS, ...stored };
}

/** Saves one print preference, keeping the rest. Device-local, never synced. */
export async function setPrintPref<K extends keyof PrintPrefs>(
  key: K,
  value: PrintPrefs[K],
) {
  const prefs = await getPrintPrefs();
  await db.kv.put({
    key: PRINT_PREFS_KEY,
    value: { ...prefs, [key]: value },
  });
}
