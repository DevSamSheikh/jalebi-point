// Token sequence QA check against the test Supabase project.
//
// Reads every order and reports, per (business date, device code):
//   - missing numbers  (a number in 1..max that no order has)
//   - duplicate numbers (the same number on more than one order)
//   - out-of-order tokens (token_number decreases along creation time,
//     ignoring orders the server already flagged as token_conflict)
//
// Run: node scripts/check-token-sequence.mjs [--date YYYY-MM-DD] [--days N]
// Exit code 1 when any finding is reported.
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(".env.test", "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
);

if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
  console.error(".env.test is missing Supabase credentials.");
  process.exit(2);
}

const args = process.argv.slice(2);
const dateFlag = args.indexOf("--date");
const daysFlag = args.indexOf("--days");
const onlyDate = dateFlag !== -1 ? args[dateFlag + 1] : null;
const days = daysFlag !== -1 ? Number(args[daysFlag + 1]) : 30;

const supabase = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);

const { error: authError } = await supabase.auth.signInWithPassword({
  email: env.TEST_USER_EMAIL,
  password: env.TEST_USER_PASSWORD,
});
if (authError) throw authError;

// Asia/Karachi calendar date, matching the app's business-date helper.
const karachiToday = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Karachi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());

const startDate = onlyDate ?? karachiToday;
// --days looks back from startDate (inclusive).
const start = new Date(`${startDate}T00:00:00Z`);
start.setUTCDate(start.getUTCDate() - (days - 1));
const startKey = start.toISOString().slice(0, 10);

const { data: orders, error } = await supabase
  .from("orders")
  .select("id, token_number, order_date, device_code, token_conflict, created_at")
  .gte("order_date", startKey)
  .order("created_at", { ascending: true });

if (error) throw error;

const groups = new Map();
for (const order of orders ?? []) {
  if (onlyDate && order.order_date !== onlyDate) continue;
  const key = `${order.order_date}|${order.device_code ?? ""}`;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(order);
}

// Numbers present anywhere for a business date, across every device code.
// A device that changes its code mid-day legitimately continues the day's
// high-water mark, so a number "missing" inside one code group may simply
// live under another code of the same date.
const numbersByDate = new Map();
for (const order of orders ?? []) {
  if (onlyDate && order.order_date !== onlyDate) continue;
  if (!numbersByDate.has(order.order_date)) numbersByDate.set(order.order_date, new Set());
  numbersByDate.get(order.order_date).add(order.token_number);
}

let findings = 0;

for (const [key, list] of [...groups.entries()].sort()) {
  const [date, code] = key.split("|");
  const label = `order_date=${date} device_code=${code || "(none)"}`;
  const numbers = list.map((o) => o.token_number);
  const max = Math.max(...numbers);
  const min = Math.min(...numbers);

  console.log(`\n${label} — ${list.length} order(s), tokens ${min}..${max}`);

  // Missing: every number in 1..max must appear at least once. Numbers that
  // exist under another device code for the same date are noted separately —
  // only numbers absent from the whole date count as findings.
  const seen = new Set(numbers);
  const dateNumbers = numbersByDate.get(date) ?? new Set();
  const missing = [];
  const elsewhere = [];
  for (let n = 1; n <= max; n++) {
    if (seen.has(n)) continue;
    (dateNumbers.has(n) ? elsewhere : missing).push(n);
  }
  if (missing.length) {
    findings += missing.length;
    console.log(`  MISSING (no order has these on this date): ${missing.join(", ")}`);
  }
  if (elsewhere.length) {
    console.log(
      `  note: ${elsewhere.length} number(s) below max are held by other device codes: ${elsewhere.join(", ")}`,
    );
  }

  // Duplicates: same number on more than one order.
  const byNumber = new Map();
  for (const order of list) {
    const arr = byNumber.get(order.token_number) ?? [];
    arr.push(order);
    byNumber.set(order.token_number, arr);
  }
  for (const [n, dupes] of [...byNumber.entries()].sort((a, b) => a[0] - b[0])) {
    if (dupes.length > 1) {
      const flagged = dupes.filter((o) => o.token_conflict).length;
      const unflagged = dupes.length - flagged;
      if (unflagged > 1) {
        // A same-(date, code) clash is expected to leave exactly one order
        // unflagged; more than one means an unexplained duplicate.
        findings += unflagged - 1;
        console.log(
          `  DUPLICATE token ${n}: ${dupes.length} orders ` +
            `(${dupes.map((o) => o.id.slice(0, 8)).join(", ")}), ` +
            `${flagged} flagged token_conflict`,
        );
      } else {
        console.log(
          `  note: token ${n} shared by ${dupes.length} orders, all but one flagged token_conflict`,
        );
      }
    }
  }

  // Out of order: along creation time the number must never go backwards,
  // except for orders already flagged as conflicts (expected clashes).
  let highest = 0;
  const outOfOrder = [];
  for (const order of list) {
    if (order.token_conflict) continue;
    if (order.token_number < highest) {
      outOfOrder.push(
        `token ${order.token_number} created after token ${highest} ` +
          `(order ${order.id.slice(0, 8)}, ${order.created_at})`,
      );
    }
    highest = Math.max(highest, order.token_number);
  }
  if (outOfOrder.length) {
    findings += outOfOrder.length;
    console.log(`  OUT OF ORDER:`);
    for (const line of outOfOrder) console.log(`    - ${line}`);
  }

  const unexplainedDupes = [...byNumber.values()].some(
    (d) => d.length - d.filter((o) => o.token_conflict).length > 1,
  );
  if (!missing.length && !outOfOrder.length && !unexplainedDupes) {
    console.log("  OK");
  }
}

if (groups.size === 0) {
  console.log("No orders found in the requested window.");
}

console.log(
  findings === 0
    ? "\nRESULT: clean — no missing, duplicate, or out-of-order tokens."
    : `\nRESULT: ${findings} finding(s).`,
);
process.exit(findings === 0 ? 0 : 1);
