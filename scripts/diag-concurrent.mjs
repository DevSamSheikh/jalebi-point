// Diagnostic 2: are migrations 20261205190000 (unique_violation handler) and
// 20261205200000 (NULL device_code index) applied? Uses a non-null device code
// so the EXISTING partial index catches the clash, forcing the exception path.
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
await supabase.auth.signInWithPassword({
  email: env.TEST_USER_EMAIL,
  password: env.TEST_USER_PASSWORD,
});

const orderDate = "2026-12-05";
const item = [
  { product_name: "DIAG", price_type: "plate", unit_price: 1, quantity: 1 },
];
const payload = (id) => ({
  id,
  token_number: 999003,
  order_date: orderDate,
  device_code: "DIAGCONC",
  status: "pending",
  order_type: "takeaway",
  created_at: new Date().toISOString(),
});

const id1 = randomUUID();
const id2 = randomUUID();
// Fire both at the same time -> both pass the SELECT check before either inserts.
const [r1, r2] = await Promise.all([
  supabase.rpc("sync_order", { p_order: payload(id1), p_items: item }),
  supabase.rpc("sync_order", { p_order: payload(id2), p_items: item }),
]);
console.log("concurrent sync 1:", r1.error ? `ERROR ${r1.error.code} ${r1.error.message}` : `ok conflict=${r1.data.token_conflict}`);
console.log("concurrent sync 2:", r2.error ? `ERROR ${r2.error.code} ${r2.error.message}` : `ok conflict=${r2.data.token_conflict}`);

await supabase.from("order_items").delete().in("order_id", [id1, id2]);
await supabase.from("orders").delete().in("id", [id1, id2]);
console.log("cleaned up");
