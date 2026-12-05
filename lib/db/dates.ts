const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Karachi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const timeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Karachi",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The Asia/Karachi calendar date as YYYY-MM-DD. */
export function karachiDateKey(date: Date = new Date()) {
  return dateFormatter.format(date);
}

/** Default business-day cutoff: the shop day ends at 4:00 AM Karachi time. */
export const DEFAULT_DAY_CUTOFF = "04:00";

const DAY_CUTOFF_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Returns a valid HH:MM cutoff, falling back to the default. */
export function normalizeDayCutoff(value: string | null | undefined) {
  return value && DAY_CUTOFF_PATTERN.test(value)
    ? value
    : DEFAULT_DAY_CUTOFF;
}

function cutoffMinutes(cutoff: string | null | undefined) {
  const [hours, minutes] = normalizeDayCutoff(cutoff).split(":").map(Number);

  return hours * 60 + minutes;
}

/**
 * The business date of a moment: the Asia/Karachi wall-clock time minus the
 * day cutoff, taken as a calendar date. With the default 04:00 cutoff, an
 * order at 01:30 belongs to the previous business day, while 04:00 and later
 * belong to the current one. A "00:00" cutoff behaves like the plain
 * Asia/Karachi calendar date.
 */
export function businessDateKey(
  date: Date = new Date(),
  cutoff?: string | null,
) {
  const wallTime = timeFormatter.format(date); // "HH:MM" in Asia/Karachi
  const [hours, minutes] = wallTime.split(":").map(Number);

  if (hours * 60 + minutes < cutoffMinutes(cutoff)) {
    return shiftDateKey(karachiDateKey(date), -1);
  }

  return karachiDateKey(date);
}

/**
 * The window of one business day for display: it starts at the cutoff on the
 * business date and ends at the cutoff on the next date.
 */
export function businessDayRange(
  date: Date = new Date(),
  cutoff?: string | null,
) {
  const startKey = businessDateKey(date, cutoff);

  return { startKey, endKey: shiftDateKey(startKey, 1) };
}

function parseDateKey(key: string) {
  const [year, month, day] = key.split("-").map(Number);

  return new Date(Date.UTC(year, month - 1, day));
}

/** Shifts a YYYY-MM-DD key by whole days. */
export function shiftDateKey(key: string, days: number) {
  const date = parseDateKey(key);
  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

/** How far back the local cache keeps orders, expenses, and closings. */
export const RECENT_DAYS = 60;

export function recentStartKey(dateKey: string = karachiDateKey()) {
  return shiftDateKey(dateKey, -RECENT_DAYS);
}
