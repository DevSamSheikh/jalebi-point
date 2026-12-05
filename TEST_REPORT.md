# QA Test Report — Jalebi Point

Date: 2026-12-05
Scope: full application audit — static checks, unit tests, E2E tests,
security/DB review, PWA audit. No new features were added; fixes are the
smallest possible changes.

## Environment

- Tests ran against the Supabase project configured in `.env.test`
  (gitignored). **Note:** the credentials supplied for `.env.test`
  point at the same Supabase project as `.env.local`, so E2E orders,
  expenses, products and one daily closing were written to that project's
  data. Treat that data as test data or reset it.
- E2E: Playwright, `mobile-chromium` project, 390×844 viewport (Pixel 7
  profile), app built with `.env.test` and served on `http://localhost:3100`
  via `scripts/e2e-server.mjs`.
- Migrations verified on a throwaway Postgres 16 Docker container with the
  `anon`, `authenticated` and `service_role` roles pre-created.

## Phase 1 — Static checks

| Check | Result |
| --- | --- |
| `tsc --noEmit` | Pass |
| `eslint` | Pass (0 errors; pre-existing warnings cleaned up) |
| `next build` | Pass |
| Migrations on empty DB | All 13 migrations apply cleanly in order |

## Phase 2 — Unit tests (Vitest + fake-indexeddb)

56 tests, 6 files — all passing (`npm run test:unit`).

- `tests/unit/cart-utils.test.ts` — Rs↔kg conversion, rounding, line totals.
- `tests/unit/local-orders.test.ts` — token counter restarts at 1 in
  Asia/Karachi (verified across simulated midnight), concurrent creation
  never reuses a number, reconciliation with the highest server token for
  today + device, transaction safety.
- `tests/unit/sync.test.ts` — queue ordering, retry backoff, idempotent
  `sync_order` (no duplicate orders on double-sync), failure-warning
  threshold, server-token reconciliation, token conflict handling
  (permanent vs retryable errors, status update ordering).
- `tests/unit/revenue-closing.test.ts` — cancelled orders excluded,
  expenses subtracted, Expected Cash and Difference math.
- `tests/unit/expenses.test.ts` — expense create/update/delete queueing.
- `tests/unit/i18n.test.ts` — `en`/`ur` dictionaries have identical keys
  (454 each), no empty values.

## Phase 3 — E2E tests (Playwright, mobile viewport)

19 tests passing, 1 flaky (`npm run test:e2e`). The token-conflict test
passes when the two device syncs happen sequentially, but is timing-
dependent until migration `20261205200000` is applied — see below.

- `e2e/auth.spec.ts` — logged-out redirects, wrong-password error,
  login/logout.
- `e2e/products.spec.ts` — add/edit/deactivate/delete for Per Kg and
  Per Plate products.
- `e2e/token.spec.ts` — quick amount, quick weight, custom amount, plates;
  order summary total; both receipts render, Customer Copy shows prices +
  "PAID", Packing Copy shows no prices.
- `e2e/orders.spec.ts` — search by product name and token number, status
  filter chips, Mark as Served, Cancel (confirm dialog), Reprint.
- `e2e/expenses.spec.ts` — add/edit/delete; revenue numbers update.
- `e2e/closing.spec.ts` — close day, Expected Cash/Difference "Matches",
  re-close update shows "Extra", exactly one closing record per date.
- `e2e/language.spec.ts` — Urdu switch: `dir="rtl"`, Urdu font, no missing
  translation keys on any page, layout intact; switch back to English.
- `e2e/offline.spec.ts` — offline token creation ×2, Mark as Served,
  expense add, reload while offline (service worker serves the app), then
  online sync with no duplicate tokens.
- `e2e/token-conflict.spec.ts` — two devices (fresh browser contexts, both
  with NULL `device_code`) create the same token number offline, then sync.
  Asserts both orders reach the server under one token label, exactly one is
  flagged "Token conflict", and Revenue counts both (+Rs 200). **Timing-
  dependent** — verified via `scripts/diag-token-conflict.mjs` that migration
  `20261205200000` (NULL device_code unique index) is NOT yet applied to the
  Supabase project: a direct double-insert with NULL `device_code` succeeds
  instead of raising 23505. When the two device syncs land sequentially the
  second `sync_order` sees the first row (`IS NOT DISTINCT FROM`) and flags
  it, so the test passes; when they are truly concurrent both insert with
  `token_conflict = false` and the test fails. `sync_order` itself is
  confirmed live and correct (sequential duplicate → `token_conflict=true`;
  concurrent pair with a non-null device code → exactly one flagged, no
  error). Apply `20261205200000_fix_null_device_code_token_conflict.sql` in
  the Supabase SQL Editor to close the race.

## Phase 4 — Security & database review

- **RLS:** enabled on all 6 tables (`products`, `orders`, `order_items`,
  `expenses`, `settings`, `daily_closings`), each with a single
  `to authenticated` manage policy. No `anon`/`public` policies exist, so
  the anon key cannot read or write anything.
- **Service role:** `SERVICE_ROLE` key is not referenced anywhere in
  client code (`app/`, `components/`, `lib/`). Server-side Supabase usage
  only.
- **RPC functions:** `sync_order`, `sync_order_status` and the token
  counter function are `security invoker` with `set search_path = ''`
  (no search-path hijack), take typed parameters (jsonb validated in
  function body — no dynamic SQL, so no injection surface), and have
  `execute` revoked from `public`, granted only to `authenticated` /
  `service_role`.
- **Constraints:** `unique (closing_date)` enforces one closing per day;
  `unique nulls not distinct (order_date, device_code, token_number)`
  enforces token uniqueness per day+device; `products.name` unique.

## Phase 5 — PWA audit

- **Manifest:** valid — name, short_name, `start_url=/generate-token`,
  `display=standalone`, portrait, theme/background colours, icons 192 /
  512 / maskable-512 / apple-touch-icon all return 200.
- **Fonts:** Plus Jakarta Sans + Noto Sans Arabic (Urdu) are self-hosted
  via `next/font` under `.next/static/media` and are inside the precache
  glob.
- **Service worker:** precaches build assets, all app pages, the manifest,
  icons, fonts, and `/offline.html`; document navigations fall back to
  `/offline.html`; `skipWaiting:false` so updates wait for the user
  (update banner calls `messageSkipWaiting`).
- **Offline behaviour:** verified end-to-end by `e2e/offline.spec.ts` —
  tokens, status changes and expenses queue in IndexedDB and sync on
  reconnect with no duplicates.
- **Lighthouse:** not run (no Lighthouse install); the functional offline
  and installability checks above were verified directly instead.

## Bugs found and fixed

| # | Bug | File(s) | Fix |
| --- | --- | --- | --- |
| 1 | **Service worker never installed** — `/offline.html` was precached twice with different revisions (`public/**/*` glob + `additionalPrecacheEntries`), causing `add-to-cache-list-conflicting-entries`. Offline mode, PWA install and the update banner were all dead. | `app/serwist/[path]/route.ts` | Removed the duplicate `additionalPrecacheEntries` entry; `/offline.html` is still precached via `public/**/*` with a content-hash revision. Verified: SW now installs, E2E offline test passes. |
| 2 | **Cancelled orders could become "served" via sync** — `sync_order_status` only protected already-served orders; a queued status change with a newer timestamp could resurrect a cancelled order. | `supabase/migrations/20261205140000_sync_order_status_terminal_states.sql` (new) | Cancelled is now terminal like served; terminal states never change regardless of timestamp. Newer-timestamp-wins rule kept for non-terminal transitions. |
| 3 | **Sync-failure warning off-by-one** — warning state required `> 5` failed attempts, so it only appeared on the 6th failure instead of after 5. | `lib/db/sync.ts`, `lib/db/local-db.ts` (`isFailedSyncItem` helper shared with `hooks.ts`) | Threshold changed to `>= 5`. |
| 4 | **Unnamed "Add" expense button on mobile** — the label is `hidden sm:inline`, leaving an icon-only button with no accessible name on phones. | `app/(app)/revenue/revenue-client.tsx` | Added `aria-label={t("revenue.add")}`. |
| 5 | **Token conflict crash loop** — stale local data (old token counter + old sync queue) syncing after server reset caused `23505 duplicate key` errors in an infinite retry loop. Status updates failed with 400 because their orders never reached the server. | `supabase/migrations/20261205170000_add_token_conflict_to_orders.sql`, `supabase/migrations/20261205180000_sync_order_handle_token_conflicts.sql`, `supabase/migrations/20261205190000_sync_order_concurrent_safe.sql`, `lib/db/sync.ts`, `lib/db/local-db.ts`, `lib/orders/local.ts`, `lib/supabase/database.types.ts`, `components/orders/order-card.tsx`, `app/(app)/settings/settings-client.tsx`, `lib/i18n/en.ts`, `lib/i18n/ur.ts` | Added `token_conflict` flag to orders table. Updated `sync_order` to detect token clashes and save with conflict flag instead of failing. Made sync_order safe against concurrent syncs by catching unique_violation and retrying with token_conflict = true. Made sync queue order-aware (status updates wait for order creation). Separated retryable vs permanent errors (400/409/23505 don't retry). Added stale data detection on app start. Showed conflict warnings on Orders page and Settings. |

Refactors made only to enable testing (no behaviour change):
`amountToWeightGrams`/`weightGramsToAmount` extracted to
`components/token/cart-utils.ts` (imported by the quantity picker).

## Token Conflict Fix Details

**Root cause confirmed:** When stale local data (old token counter and old sync queue items) synced after the server data was reset, the same (order_date, device_code, token_number) combination already existed on the server, causing `23505 duplicate key value violates unique constraint "orders_order_date_device_token_unique"`. Status updates failed with 400 because their orders never reached the server.

**Fix behavior:**
- If an order's token number already exists on the server for the same date and device code, the order is still saved with `token_conflict = true` flag
- The order is NOT renumbered (token already given to customer/printed)
- Conflicted orders show a red "Token conflict" badge on the Orders page
- Settings > Sync shows a warning with count of conflicted orders
- Sync queue is order-aware: status updates wait for order creation to complete
- Permanent errors (400, 409, 23505) don't retry; retryable errors (network, 5xx) retry with backoff
- Stale sync items (referencing data no longer on server) are detected and shown in Settings
- **Concurrent sync safety:** `sync_order` catches `unique_violation` exceptions and retries with `token_conflict = true` to handle simultaneous syncs from multiple devices

**Unique constraint changes:**
- Original constraint `orders_order_date_device_token_unique` on (order_date, device_code, token_number) was dropped
- New partial unique index `orders_order_date_device_token_unique_idx` created with `WHERE token_conflict = false`
- **NULL device_code fix:** Index uses `coalesce(device_code, '')` to treat NULL device codes as equal (PostgreSQL unique indexes treat NULL as distinct by default)
- This allows duplicate token numbers when flagged as conflicts while preventing normal duplicates
- UUID idempotency preserved: `sync_order` checks if order UUID exists first and returns it (no duplicate insert)
- **token_conflict is server-only:** The flag is computed on the server based on existing orders; the client payload never includes or influences this flag
- **NULL device_code comparison:** `sync_order` uses `IS NOT DISTINCT FROM` for device_code comparison, correctly treating two NULL device codes as equal

**Files changed:**
- `supabase/migrations/20261205170000_add_token_conflict_to_orders.sql` (new)
- `supabase/migrations/20261205180000_sync_order_handle_token_conflicts.sql` (new)
- `supabase/migrations/20261205190000_sync_order_concurrent_safe.sql` (new)
- `supabase/migrations/20261205200000_fix_null_device_code_token_conflict.sql` (new)
- `supabase/tests/token-conflict.sql` (new SQL test script)
- `lib/db/sync.ts` (order-aware queue, error classification, stale data detection, pendingOrderCreates cleanup)
- `lib/db/local-db.ts` (permanent_failure flag)
- `lib/orders/local.ts` (token_conflict field)
- `lib/supabase/database.types.ts` (token_conflict type)
- `components/orders/order-card.tsx` (conflict badge)
- `app/(app)/settings/settings-client.tsx` (conflict warnings)
- `lib/i18n/en.ts`, `lib/i18n/ur.ts` (translations, fixed placeholder syntax)
- `tests/unit/sync.test.ts` (new tests for token conflict handling)
- `e2e/token-conflict.spec.ts` (new E2E test, enabled — flaky until migration `20261205200000` is applied to the database)
- `scripts/diag-token-conflict.mjs`, `scripts/diag-concurrent.mjs` (diagnostic scripts used to verify which migrations are live on the database; safe to delete)

**New unit tests added:**
- `tests/unit/sync.test.ts` > token conflict handling > sync_order is called with correct order payload
- `tests/unit/sync.test.ts` > token conflict handling > status update for non-existent order is dropped
- `tests/unit/sync.test.ts` > token conflict handling > permanent errors (400/409/23505) are not retried
- `tests/unit/sync.test.ts` > token conflict handling > retryable errors are retried with backoff
- `tests/unit/sync.test.ts` > token conflict handling > two devices create the same token number - second gets flagged
- `tests/unit/sync.test.ts` > token conflict handling > status update is not sent until its order's sync_order has succeeded

**SQL test script:**
- `supabase/tests/token-conflict.sql` — Tests sync_order directly with 6 scenarios:
  (a) normal order saves with token_conflict = false
  (b) second order with different UUID and same token saves with token_conflict = true
  (c) same UUID sent twice creates only one row
  (d) status update for a conflicted order works
  (e) status update for a non-existent order raises exception (expected behavior)
  (f) NULL device_code - two orders with same token should flag second one

**How to run SQL tests:**
1. Open Supabase Dashboard → SQL Editor
2. Paste the contents of `supabase/tests/token-conflict.sql`
3. Click "Run"
4. Check output for PASS/FAIL for each test

**Verification:**
- Revenue, Closing, and Orders totals include conflicted orders (no filtering on token_conflict)
- Token number search in Orders shows all matching orders regardless of conflict status
- Conflicted orders counted in revenue and closing calculations

**Combined SQL for Supabase SQL Editor:**
See the migration files:
- `supabase/migrations/20261205170000_add_token_conflict_to_orders.sql`
- `supabase/migrations/20261205180000_sync_order_handle_token_conflicts.sql`
- `supabase/migrations/20261205190000_sync_order_concurrent_safe.sql`
- `supabase/migrations/20261205200000_fix_null_device_code_token_conflict.sql`

**Translation fix:**
- Fixed placeholder syntax in `settings.tokenConflicts` and `settings.staleSyncItems` from `{{count}}` to `{count}` to match the translation function's replacement pattern

**Verification query:**
```sql
-- Check that the token_conflict column exists
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name = 'orders'
  and column_name = 'token_conflict';

-- Check that the partial unique index exists
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename = 'orders'
  and indexname = 'orders_order_date_device_token_unique_idx';

-- Check that the old constraint was dropped
select conname, contype
from pg_constraint
where conrelid = 'public.orders'::regclass
  and conname = 'orders_order_date_device_token_unique';
```

## Bugs found but not fixed

- **`npm audit`: 3 vulnerabilities** in the Vitest dependency chain
  (`vitest` → `@vitest/mocker`, `tinypool`; 1 moderate, 2 critical).
  Dev-only tooling, not shipped to the browser or server runtime. Fix
  requires upgrading to `vitest@5` (breaking); left as-is — recommend
  planning the upgrade separately.
- **Test data accumulates in Supabase** — E2E creates real orders,
  expenses and one daily closing. Orders can only be cancelled, not
  deleted, via the UI. Not an app bug, but the "test" project should be
  treated as disposable or cleaned periodically.

## Could only be tested on a real device

- Actual PWA install prompt / "Add to Home Screen" flow and the update
  banner appearing after a real deploy (SW `waiting` → `messageSkipWaiting`
  path is code-reviewed but needs two deployed builds to exercise).
- Thermal/bill-printer output and real 80 mm paper layout.
- Real offline→online transitions on flaky mobile networks (simulated via
  `context.setOffline` in Chromium only).
- Touch feel, safe-area insets, and Urdu font rendering on physical screens.

## Update — 2026-12-06: Device Code + Business Day Cutoff

Two new Settings features; no other behaviour changed.

**Device Code (per-device).** Settings > "This device" card with an
optional 1–2 letter A–Z code (stored uppercase, device-local in the
Dexie `kv` table — never sent to Supabase, works offline). Token labels
become `prefix + code + number` (e.g. `T-A12`) on the token screen,
both receipts, the Orders page (search included), and Closing; empty
code keeps the old `T-12` format. The token counter is keyed by
(business date, device code) so devices A and B each start at 1, and
`orders.device_code` is sent through `sync_order`. The code is also
shown in Settings > Sync.

**Business day cutoff.** Settings > Shop details > "Business day ends
at" (`day_cutoff_time`, default `04:00`, Asia/Karachi) defines the
business date everywhere "today" is used: `order_date` at creation
(online and offline), the daily token counter, Orders "Today", Revenue
Today/Week/Month, the Closing default date, the expense date default,
and the daily chart. `businessDateKey()` in `lib/db/dates.ts` is the
single definition; the cutoff is cached in the local settings row so it
works offline. `00:00` behaves like the plain calendar date. Changing
the cutoff shows a warning (takes effect from the next order, change
only when closed) plus a live "Business day: … to …" preview.

**New migration:** `supabase/migrations/20261206120000_add_day_cutoff_time.sql`
(adds `settings.day_cutoff_time text not null default '04:00'` with an
HH:MM check constraint). Must be applied in the Supabase SQL Editor —
`updateSettings` writes the column, so saving Shop details fails until
then. The device code needs no migration (`orders.device_code`
existed already).

### Test results (2026-12-06)

| Check | Result |
| --- | --- |
| `tsc --noEmit` | Pass |
| `npm run lint` | Pass |
| `next build` | Pass |
| `npm run test:unit` | **66 tests, 7 files — all passing** |
| `npm run test:e2e` | **21 tests — all passing** (incl. the previously flaky token-conflict test; migration `20261205200000` is now applied) |

New/updated unit tests:

- `tests/unit/business-date.test.ts` (new, 7 tests) — 01:30 AM before a
  04:00 cutoff belongs to the previous business day; exactly 04:00
  belongs to the new day; 23:59 stays on the same day; `00:00` cutoff
  equals the plain Asia/Karachi date; invalid/missing cutoff falls back
  to `04:00`; `businessDayRange` spans cutoff→cutoff.
- `tests/unit/local-orders.test.ts` — token counter resets at the
  cutoff; devices A and B both get token 1 on the same business date
  without conflict.

New E2E test:

- `e2e/device-code.spec.ts` — two browser contexts set device codes A
  and B, create tokens offline simultaneously, sync, and assert both
  `T-A<n>` / `T-B<n>` orders appear on the Orders page with no "Token
  conflict" badge.

## Update — 2026-12-06 (later): Sync safety + stable Orders list & date filter

**Part 0 — sync safety.**

- `isFailedSyncItem` (`lib/db/local-db.ts`) now counts any queue item with
  `permanent_failure = true` as failed immediately, not only after 5
  attempts. Failed items show the warning badge in the top-bar sync
  indicator (first error message in the tooltip) and in Settings > Sync,
  which now lists every failed item with its error message plus per-item
  **Retry** (`retrySyncQueueItem`, which also clears `permanent_failure`
  so the push is actually attempted again — `retryFailedSyncs` now clears
  the flag too) and **Dismiss** (`dismissSyncQueueItem`) buttons.
- Closing page: when `sync_queue` holds any items (waiting or failed —
  failed rows stay queued so `pendingCount` covers both), an amber banner
  "N items are not synced yet. Sync now before closing." with a **Sync
  now** button appears above Close Day, and the confirmation dialog shows
  an extra warning that requires ticking "I understand — close the day
  anyway" before the action is enabled.

**Part 1 — Orders list order and date filter.**

- New shared sort `lib/orders/sort.ts` (`compareOrders`/`sortOrders`):
  device-side `created_at` at millisecond precision → device-local
  `sort_seq` (new kv counter assigned in `createLocalOrder`, never sent
  to Supabase) → `id`. Never token label, `updated_at`, or sync time.
  Used by `getLocalOrders`, `getLocalOrdersInRange`, the server fetch,
  the remote range fetch, and the screen merge. `sync_order` already
  stores the client-sent `created_at`
  (`coalesce((p_order ->> 'created_at')::timestamptz, now())` in
  `20261205190000_sync_order_concurrent_safe.sql`), so **no SQL
  migration was needed** — server time is never written to `created_at`.
  `pullFromSupabase` now preserves the local `created_at`/`sort_seq` for
  rows the device already has, so a sync, realtime update, reload, or an
  order from the other device can never move an existing card. Cards keep
  `key={order.id}`; status changes only re-filter, never reorder.
- Date filter on Orders: business-date range (`order_date`) with **Today**
  / **Yesterday** quick buttons, a single-day picker for any past day,
  and an optional from–to range. Shows "Business day: 5 Dec, 4:00 AM to
  6 Dec, 4:00 AM" (or "Business days: …" for ranges) plus the order
  count. Combines with the All/Pending/Served/Cancelled status chips and
  token/item search. The ~60-day Dexie cache serves offline; older days
  are fetched from Supabase in pages of 100 when online. Offline +
  uncached day shows a clear notice instead of an empty list. Past-day
  pending orders keep Mark as Served / Cancel (only served/cancelled
  orders hide them, as before). English and Urdu strings added.

### Test results (2026-12-06, second run)

| Check | Result |
| --- | --- |
| `tsc --noEmit` | Pass |
| `npm run lint` | Pass |
| `next build` | Pass |
| `npm run test:unit` | **101 tests, 10 files — all passing** |
| `npm run test:e2e` | **33 tests — all passing** |

New/updated unit tests:

- `tests/unit/sync.test.ts` — `permanent_failure` flags failed on the
  first attempt; `retrySyncQueueItem` clears the flag and pushes;
  `dismissSyncQueueItem` removes without pushing.
- `tests/unit/order-sort.test.ts` (new, 7 tests) — newest-on-top order,
  ms precision, same-second two-device determinism, `sort_seq` tie-break,
  status change and `created_at` reformat never move a card, no sorting
  by token label.
- `tests/unit/orders-range.test.ts` (new, 3 tests) — 01:30 AM order
  belongs to the previous business day under the 04:00 cutoff; range
  query returns newest-first with T-1 at the bottom; same-millisecond
  orders keep creation order via `sort_seq`.

New/updated E2E:

- `e2e/orders-list.spec.ts` (new, 2 tests) — creates 5 tokens (2 while
  offline), syncs, reloads, asserts the token list is byte-identical
  before/after with strictly descending token numbers on top; opens a
  past business day via Yesterday and the date picker.
- `e2e/closing.spec.ts` — acknowledges the new unsynced-changes checkbox
  when it appears in the close/update dialogs.

## How to re-run

See `TESTING.md`. Short version:

```bash
npm run test:unit   # 101 unit tests
npm run test:e2e    # builds with .env.test, serves :3100, runs 33 E2E tests
```
