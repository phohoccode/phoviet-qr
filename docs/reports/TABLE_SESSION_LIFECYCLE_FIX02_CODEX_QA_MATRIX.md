# TABLE SESSION LIFECYCLE FIX02 - Codex QA matrix

Environment: disposable local Supabase only (`http://127.0.0.1:15421`), branch `main`, HEAD `27ce98b` at audit start. No linked, staging, VPS, or production database was modified.

| Check | Result | Evidence |
|---|---:|---|
| Reproduce revenue mismatch in normal file order | PASS (reproduced) | `25467 = 24690 + 777` in `daily-revenue.test.ts` |
| Disposable pre-fix baseline copy | PASS (failure reproduced as expected) | 1 failing assertion, exit 1; raw log `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_DAILY_REVENUE_BASELINE.log` |
| Run takeaway test alone | PASS | 1 test passed, 2 skipped |
| Run revenue file after fix | PASS | 3/3 tests |
| Revenue file with Vitest shuffle seed `20261027` | PASS | 3/3 tests, reordered execution, exit 0; raw log `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_DAILY_REVENUE_SHUFFLE.log` |
| FIX01/FIX02 lifecycle integration | PASS | 7/7 tests |
| Lifecycle + revenue together | PASS | 10/10 tests |
| PIN, QR, billing focused integration | PASS | 42/42 tests |
| Unit suite | PASS | 31 files, 209/209 tests, exit 0 |
| Auth suite | PASS | 10 files, 55/55 tests, exit 0 |
| Typecheck | PASS | `npm run typecheck` |
| Production build | PASS | `npm run build` |
| Installed RPC inspection | PASS | `pg_get_functiondef` confirms channel filter and both payment authorities |
| Full integration suite | PASS | 27 files, 191/191 tests, exit 0; raw log `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_BROAD_INTEGRATION_FINAL.log` |
| Full lint | PASS | `npm run lint` (`eslint . --max-warnings=0`) |
| Browser smoke | PASS | `node tests/integration/table-session-lifecycle-browser.mjs`, UI1-UI10 PASS, console errors 0, exit 0; raw log `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_BROWSER_E2E.log`, JSON evidence `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX01_BROWSER_E2E.json` |
| Local migration list | PASS | `supabase migration list --local`, exit 0; `20261028000100` present |
| Linked migration list (read-only) | NO-GO for linked target | `supabase migration list --linked`, exit 0; linked remote is missing `20261028000100`; no apply was attempted |

## Command evidence

```text
npx vitest run --config tests/integration/vitest.config.mts tests/integration/reports/daily-revenue.test.ts
  3/3, exit 0
npx vitest run --config tests/integration/vitest.config.mts tests/integration/table-session-lifecycle.test.ts
  7/7, exit 0
npx vitest run --config tests/integration/vitest.config.mts tests/integration/table-pin.test.ts tests/integration/table-pin-migration.test.ts tests/integration/table-qr.test.ts tests/integration/billing/session-billing.test.ts
  42/42, exit 0
npx vitest run --config tests/integration/vitest.config.mts
  27 files, 191/191, exit 0
npm run typecheck
  exit 0
npm run lint
  exit 0
npm run build
  exit 0
npx supabase migration list --local
  exit 0; 20261028000100 present
npx supabase migration list --linked
  exit 0; 20261028000100 missing remotely
```

The baseline, broad, shuffle, and SQL diagnostic logs are stored under `docs/reports/evidence/`; the final broad run is preserved in `TABLE_SESSION_LIFECYCLE_FIX02_BROAD_INTEGRATION_FINAL.log`.

## Regression assertions

The updated test continues to assert:

- takeaway payment date comes from `payments.paid_at`;
- a pre-payment order is excluded;
- `netCollected`, order count, channel breakdown, and reconciliation are correct;
- the first test's dine-in settlement cannot pollute the takeaway-only assertion.

## Security and lifecycle checks

The focused lifecycle suite covers empty close, expired close without TTL extension, expiry boundary, accepted-order rejection, cancelled/completed historical-order rejection, stale close conflict, and concurrent close serialization. Supporting real-DB suites cover the remaining invariants:

| Invariant | Authoritative evidence |
|---|---|
| one audit/outbox event, idempotent replay, new session ID/PIN | `table-session-lifecycle.test.ts`, `closes an empty active session atomically...` |
| expired boundary and PIN rotation does not renew TTL | `table-session-lifecycle.test.ts`, `treats the expiry boundary...`; `table-pin.test.ts`, `20 same-key rotations...` |
| pending/review/successful payment and receipt block empty close | `table-session-lifecycle.test.ts`, `rejects a session with an order...`; `billing/session-billing.test.ts`, `stale financial/session versions...`, `HF01 no successful payment means no receipt...` |
| checkout-pending stays occupied; paid close preserves bounded receipt access | `billing/session-billing.test.ts`, `20 simultaneous confirmations...`; `HF01 holder keeps exactly one immutable final receipt...` |
| concurrent close, stale version, store scope and owner-only ACL | `table-session-lifecycle.test.ts`; `billing/session-billing.test.ts`, `owner identity/store substitution...`; `table-pin.test.ts`, `owner scope/RPC grants...` |
| old guest grant cannot access the new session | `qr-sessions.test.ts`, `closed sessions and old code/token/replay never revive a session`; `phase2-flow.test.ts`, `closed fixture session revokes old devices...` |
| no secret/PIN/grant proof in public projections or lifecycle response | `table-pin.test.ts`, `open/reveal stores only contextual HMAC/ciphertext...`; `table-session-lifecycle.test.ts` owner projection/ACL assertions |

The existing FIX01 command remains the only authority for empty-session closure; `sessionLifecycle` is an informational projection and is never used as authorization.
