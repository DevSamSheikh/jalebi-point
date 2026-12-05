import {
  DEFAULT_DAY_CUTOFF,
  karachiDateKey,
  normalizeDayCutoff,
} from "./dates";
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

/**
 * Key of the daily token counter for one business date and device code, so
 * two coded devices each keep their own count and both can start at 1.
 */
export function tokenCounterKey(
  dateKey: string = karachiDateKey(),
  deviceCode: string | null = null,
) {
  return `token_counter:${dateKey}:${deviceCode ?? ""}`;
}

/**
 * Key of the per-business-date high-water mark: the highest token number
 * this device has issued today, across every device code it has used. It
 * keeps numbering continuous when the device code is set, changed, or
 * removed mid-day, and it is what a wiped device recovers from the server.
 */
export function tokenHighWaterKey(dateKey: string) {
  return `token_hw:${dateKey}`;
}

/** The optional device code saved on this device only, or null. */
export async function getDeviceCode(): Promise<string | null> {
  const row = await db.kv.get(DEVICE_CODE_KEY);

  return typeof row?.value === "string" && row.value.trim()
    ? row.value
    : null;
}

/** Saves (or clears) the device code, always stored uppercase. Device-local, never synced. */
export async function setDeviceCode(code: string | null) {
  const value = code?.trim().toUpperCase() || null;

  if (value === null) {
    await db.kv.delete(DEVICE_CODE_KEY);
  } else {
    await db.kv.put({ key: DEVICE_CODE_KEY, value });
  }
}

/**
 * The business-day cutoff ("HH:MM", Asia/Karachi) from the cached settings
 * row, so order dates and token counters work offline. Defaults to 04:00.
 */
export async function getDayCutoffTime(): Promise<string> {
  try {
    const row = await db.settings.get(1);

    return normalizeDayCutoff(row?.day_cutoff_time);
  } catch {
    return DEFAULT_DAY_CUTOFF;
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
