const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Karachi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The Asia/Karachi calendar date as YYYY-MM-DD. */
export function karachiDateKey(date: Date = new Date()) {
  return dateFormatter.format(date);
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
