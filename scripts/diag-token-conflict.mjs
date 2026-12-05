// Diagnostic: checks which token-conflict migrations are live on the test DB.
// Run: node scripts/diag-token-conflict.mjs
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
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

const supabase = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);

const { error: authError } = await supabase.auth.signInWithPassword({
  email: env.TEST_USER_EMAIL,
  password: env.TEST_USER_PASSWORD,
});
if (authError) throw authError;
console.log("signed in as", env.TEST_USER_EMAIL);

const orderDate = "2026-12-05"; // today (Asia/Karachi)
const token = 999001; // high unused token number
const item = [
  { product_name: "DIAG", price_type: "plate", unit_price: 1, quantity: 1 },
];

const orderPayload = (id) => ({
  id,
  token_number: token,
  order_date: orderDate,
  device_code: null, // NULL device code = the bug scenario
  status: "pending",
  order_type: "takeaway",
  created_at: new Date().toISOString(),
});

const ids = [];
async function cleanup() {
  for (const id of ids) {
    await supabase.from("order_items").delete().eq("order_id", id);
    await supabase.from("orders").delete().eq("id", id);
  }
}

// --- Test 1: sync_order twice, sequentially, NULL device_code, same token ---
const id1 = randomUUID();
const id2 = randomUUID();
ids.push(id1, id2);

const r1 = await supabase.rpc("sync_order", {
  p_order: orderPayload(id1),
  p_items: item,
});
console.log("sync 1:", r1.error ? `ERROR ${r1.error.code} ${r1.error.message}` : `ok conflict=${r1.data.token_conflict}`);

const r2 = await supabase.rpc("sync_order", {
  p_order: orderPayload(id2),
  p_items: item,
});
console.log("sync 2:", r2.error ? `ERROR ${r2.error.code} ${r2.error.message}` : `ok conflict=${r2.data.token_conflict}`);

// --- Test 2: direct insert pair to probe the unique index on NULL device_code ---
const id3 = randomUUID();
const id4 = randomUUID();
ids.push(id3, id4);
const directRow = (id) => ({
  id,
  token_number: 999002,
  order_date: orderDate,
  total_amount: 1,
  status: "pending",
  device_code: null,
  order_type: "takeaway",
  token_conflict: false,
});

const d1 = await supabase.from("orders").insert(directRow(id3));
console.log("direct insert 1:", d1.error ? `ERROR ${d1.error.code}` : "ok");
const d2 = await supabase.from("orders").insert(directRow(id4));
console.log(
  "direct insert 2 (same NULL device + token, conflict=false):",
  d2.error
    ? `ERROR ${d2.error.code} ${d2.error.message}`
    : "OK -> index treats NULLs as DISTINCT (old index still live)",
);

await cleanup();
console.log("cleaned up", ids.length, "test orders");
