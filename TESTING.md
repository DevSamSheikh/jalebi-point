# Testing

QA suite for Jalebi Point. Two layers:

- **Unit tests (Vitest)** — pure business logic and the Dexie local store.
  No network or Supabase needed.
- **E2E tests (Playwright)** — real browser on a mobile viewport against a
  running app + Supabase.

## Setup

```bash
npm install
npx playwright install chromium   # once, for E2E
```

Create `.env.test` (gitignored) with the **test** Supabase project:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<test-project>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
TEST_USER_EMAIL=owner@example.com
TEST_USER_PASSWORD=...
```

Apply all files in `supabase/migrations/` to the test project first, and make
sure `TEST_USER_EMAIL` is a confirmed owner account (no public signup).

> Never point `.env.test` at production data — E2E creates real rows.

## Commands

| Command | What it does |
| --- | --- |
| `npm run test:unit` | Vitest unit tests (`tests/unit/**`) |
| `npm run test:e2e` | Builds the app with `.env.test`, starts it on :3100, runs Playwright (`e2e/**`) |
| `npm run test:e2e:ui` | Same, with the Playwright UI |
| `npm test` | Alias for `test:unit` |

## What is covered

- `tests/unit/cart-utils.test.ts` — Rs↔kg conversion, rounding, line totals
- `tests/unit/local-orders.test.ts` — daily token counter (Karachi midnight,
  concurrency, counter reconciliation), order status rules
- `tests/unit/sync.test.ts` — sync queue ordering, backoff, idempotent
  `sync_order`, failure warning threshold, server-token reconciliation
- `tests/unit/revenue-closing.test.ts` — revenue/closing math, cancelled
  orders excluded, expected cash & difference
- `tests/unit/expenses.test.ts` — expense create/update/delete + queue
- `tests/unit/i18n.test.ts` — `en`/`ur` key parity, no empty values

E2E specs live in `e2e/`: `auth`, `products`, `token`, `orders`, `expenses`,
`closing`, `language`, `offline`.

## Database-level checks

Migrations can be verified on any Postgres 15+ by creating the Supabase roles
first:

```sql
create role authenticated; create role anon; create role service_role;
```

then applying `supabase/migrations/*.sql` in filename order.
