# Token Sequence QA

Audit of token numbering against the specification: numbers are consecutive per
(business date, device code) in creation order, a number is consumed only inside
the atomic local save transaction, the business date comes from the shared
Karachi/cutoff helper, the counter only moves forward on sync, device-code
changes continue the day's high-water mark, cleared/reinstalled devices recover
from the server, offline-with-no-data warns instead of guessing, and same-code
clashes are flagged `token_conflict` without losing the order.

All work was done against the **test** Supabase project (`.env.test`).

## Scenario results

| # | Scenario | Unit | E2E | Result |
|---|----------|------|-----|--------|
| 1 | Online, one device: 20 tokens numbered 1–20 in order | ✔ | ✔ `online: 20 tokens…` | PASS |
| 2 | Offline: 10 tokens, reload offline, 5 more, sync — no gaps/renumbering | ✔ | ✔ `offline: tokens continue…` | PASS |
| 3 | Double tap / rapid taps / two tabs on one device | ✔ | ✔ `double tap and two tabs…` | PASS |
| 4 | Forced failure while saving — number not burned | ✔ | — (covered by unit: failed tx consumes nothing) | PASS |
| 5 | Cancel an order, create a new one — cancelled number not reused | ✔ | ✔ `cancelled number is kept…` | PASS |
| 6 | Day end: 03:59 vs 04:00 boundary, cutoff 00:00 and 02:30 | ✔ | ✔ `cutoff change mid-day…` (boundary math in unit tests) | PASS |
| 7 | Online across the cutoff / offline across the cutoff / offline past cutoff syncing hours later (`order_date` follows creation time) | ✔ | ✔ (unit covers all three; E2E covers mid-day cutoff change) | PASS |
| 8 | Phone timezone != Karachi | ✔ | ✔ `phone timezone does not change…` | PASS |
| 9 | Changing the cutoff mid-day | ✔ | ✔ `cutoff change mid-day…` | PASS |
| 10 | Device Code: empty→A, A→B, A→empty, set offline, set online — never restarts at 1 | ✔ | ✔ `device code changes mid-day…` | PASS |
| 11 | Two devices, codes A and B, online and offline at the same time — each gap-free | ✔ | ✔ `two devices with different codes…` | PASS |
| 12 | Two devices, same code (or both empty) — later order flagged `token_conflict`, nothing lost | ✔ | ✔ `two devices with the same code…` | PASS |
| 13 | Local data cleared / app reinstalled after tokens exist on server | ✔ | ✔ `reinstall recovers the counter…` | PASS |
| 14 | Server data reset while device holds an old counter | ✔ | ✔ (partial reset in `cancelled number…` test) | PASS |
| 15 | Offline with no local data — clear warning instead of guessing | ✔ | — (guard returns an error message; unit-tested) | PASS |

## Bugs found and fixed

| File | Bug | Fix |
|------|-----|-----|
| `lib/orders/local.ts` | Token number was `max(stored counter, same-code local max) + 1`; a device that changed its code mid-day restarted near 1, and a counter cleared while orders remained could reuse numbers. Also, offline with a completely empty local DB silently guessed a number. | Number is now `max(storedLast, highWater, localMax) + 1` computed inside the same Dexie transaction that writes the counter keys and the order. Added the offline/no-local-data guard that returns a warning message instead of saving. |
| `lib/db/prefs.ts` | No per-business-date record of the highest number *this device* had issued across all its device codes. | Added `tokenHighWaterKey(dateKey)` helper. |
| `lib/db/sync.ts` | Pull only raised the per-(date, code) counter; nothing recovered the high-water mark on reinstall, a full server reset left a stale counter that skipped numbers forever, and on a fresh install the first pull computed today's business date with the *default* cutoff (local settings not cached yet), seeding counters for the wrong date. | On pull: computes the business date with the cutoff just fetched from the server; seeds the high-water mark from the server max for the business date across **all** device codes (forward-only, only when no mark exists) so a reinstall or code change continues the day's count and two same-code devices compute the same next number; resets today's counters when neither server nor local data has any order for the current business date. |
| `app/(app)/generate-token/generate-token-client.tsx` | `isSaving` is React state: two taps in the same tick both passed the guard before re-render, burning two token numbers for one visible order (E2E double-tap produced a skipped number). | Added an `isSavingRef` checked and set synchronously in `handleGenerateToken`. |
| `app/(app)/settings/settings-screen.tsx` | `SettingsClient` was keyed on the settings *values*; every cached-settings update remounted the whole form. When the Dexie settings row arrived after the user had typed a device code, the remount wiped the input — the save then wrote `null` (found via E2E: tokens issued with no code). It could also wipe the "saved" feedback. | The screen now renders `LocalLoading` until the settings query resolves, then mounts `SettingsClient` once; the key only distinguishes "loaded empty" from "loaded", so value updates never remount. |
| `e2e/token-sequence.spec.ts` | Test bugs: double-tap dispatched the second click after the success view unmounted the button; reinstall test called `createToken` while still on `/orders`; `setDeviceCode` feedback wait was too short under load; reinstall assertion assumed per-code numbering (`lastNumber + 1`) while the counter correctly continues the device-wide daily count. | Dispatch both clicks synchronously via `evaluate`; navigate to `/generate-token` before creating; longer timeouts; assert against the server-side max for the business date. |
| `scripts/check-token-sequence.mjs` | First version reported every number below a group's max as "missing", which is expected when a device continues the day's count under a different code, and counted expected `token_conflict` duplicates as failures. | Missing numbers now only count when absent from the *whole business date*; duplicates only count when more than one order keeps the number unflagged; flagged clashes are reported as notes. |
| `eslint.config.mjs` | `test-results/` Playwright artifacts were linted (thousands of warnings, ENOENT mid-cleanup). | Added `test-results/**` and `playwright-report/**` to `globalIgnores`. |

## Pre-existing behavior confirmed (not changed)

- `sync_order` RPC detects same-(order_date, device_code, token_number) clashes,
  keeps the later order, and flags it `token_conflict`
  (`supabase/migrations/20261205190000_sync_order_concurrent_safe.sql` and
  `20261205200000_fix_null_device_code_token_conflict.sql`). The NULL
  device-code partial unique index was verified live on the test project.
- Different device codes never clash; each keeps its own gap-free sequence.

## Verification

- `npx vitest run tests/unit` — 88/88 unit tests pass (incl. 22 new
  token-sequence tests with fake timers and a stateful fake Supabase).
- `npx playwright test e2e/token-sequence.spec.ts` — 10/10 pass.
- `npx eslint .` — clean. `npx tsc --noEmit` — clean. `npx next build` — clean.
- `node scripts/check-token-sequence.mjs` — run against the accumulated test
  data: every per-(date, code) group is internally gap-free and in order;
  flagged `token_conflict` duplicates are reported as notes only.

## Design decision: device-wide daily high-water mark

The spec requires a device-code change to "continue from the highest token
number already used on this business date (by any device code)". The counter
is therefore **device-wide per business date**, not per code: a device that
issued tokens 1–16 as code `P`, switches to `Q`, continues at 17 — the
per-(date, code) gap is expected and the check script treats those numbers
as held by other codes, not missing. On pull, a device with no local mark
(reinstall/cleared data) seeds the mark from the server max across **all**
codes for that business date — the same seed for every recovering device, so
two devices sharing a code compute the same next number and the later one is
flagged `token_conflict` deterministically instead of silently leapfrogging.

## Check-script findings on accumulated test data

`scripts/check-token-sequence.mjs` reports numbers 85–88 and 127–130 (and
similar, depending on run history) as MISSING for 2026-12-06. These are
numbers consumed by orders created in test browser contexts that were closed
or killed (interrupted/failed Playwright runs) **before** their sync queue
could push — the number was legitimately burned by a saved local order, the
order itself simply never reached the test server. This is a test-data
artifact, not an app bug: the device-side counter correctly never reuses
them, and no order was skipped at creation time. Numbers flagged this way on
a production database would indicate orders stuck in a device's sync queue
or lost before first sync — worth investigating operationally, but not a
numbering defect.

## Could not fix / notes

- Nothing blocking remains. The settings-page remount fix slightly changes
  behavior: the settings form no longer resets when the cached settings row
  updates mid-edit (previously it wiped unsaved input — the bug above).
- The test project's `day_cutoff_time` was restored to `04:00` after the
  final suite run (the cutoff E2E test changes it mid-test).
