# OWNER TAKEAWAY QUICK PIN FIX01 — QA and acceptance

Date: 2026-10-28 Asia/Ho_Chi_Minh. All executed runtime evidence is local. No hosted database, real payOS channel or production environment was tested or changed. A signed synthetic webhook uses the real adapter/transaction; no provider network IO or business-RPC mocks establish DB behavior.

## Commands and observed results

| Command | Exit | Observed result |
| --- | --- | --- |
| Baseline `npm run typecheck` | 0 | Application types pass before implementation |
| Baseline `npm run lint` | 0 | No warnings/errors |
| Baseline `node node_modules/vitest/vitest.mjs run --config tests/unit/vitest.config.mts tests/unit/pickup.test.ts tests/unit/orders/owner-orders.test.ts` | 0 | 2 files / 8 tests |
| `npm run typecheck` | 0 | Final application types pass |
| `npm run lint` | 0 | Final lint passes |
| `node node_modules/vitest/vitest.mjs run --config tests/unit/vitest.config.mts` | 0 | 33 files / 234 tests |
| `npm run test:auth` | 0 | 10 files / 55 tests |
| `node node_modules/vitest/vitest.mjs run --config tests/integration/vitest.config.mts tests/integration/payments/payments.test.ts` | 0 | 1 file / 34 tests, real local DB; includes 8 FIX01 cases plus 26 prior payment/pickup cases |
| `node node_modules/vitest/vitest.mjs run --config tests/integration/vitest.config.mts tests/integration/payments/quick-pin-migration.test.ts tests/integration/payments/pickup-migration.test.ts tests/integration/payments/pickup-alias-migration.test.ts tests/integration/orders/owner-queue.test.ts` | 0 | 4 files / 16 tests; disposable migrations and local owner queue |
| `node tests/integration/payments/quick-pin-browser.mjs` | 0 | 6 acceptance groups, real production Next build, Auth, API, PostgreSQL and Chromium |
| `node node_modules/vitest/vitest.mjs run --config tests/ui/vitest.config.mts` | 1 | 45 files: 44 pass / 1 fails; 463 tests pass / 3 fail in unrelated revenue banner |
| `git diff --check` | 0 | Clean whitespace |
| `supabase migration up --local` | 0 | Only pending FIX01 forward migration applied, after disposable migration acceptance |

Browser artifact: `docs/reports/evidence/OWNER_TAKEAWAY_QUICK_PIN_FIX01_BROWSER.json`. It records only case names/result/environment, never the configured test PIN, user credentials, cookies, access tokens, API bodies or logs. Existing payment suite regenerates older benchmark artifacts as a side effect; those incidental updates are not FIX01 deliverables.

## T01–T15 matrix

| ID | Result | Direct evidence / limits |
| --- | --- | --- |
| T01 | PASS local | Existing payment/pickup integration runs with quick PIN explicitly disabled before every test; correct customer proof, replay, expiry and locking behavior remain covered. |
| T02 | PASS local | FIX01 integration first submits a distinct fallback candidate while disabled: `INVALID_PICKUP_CODE`, no completion. Numeric collision is separately tested as a valid customer proof. |
| T03 | PASS local | Unit config cases include disabled, absent/blank, malformed lengths, letters, spaces, newline and non-ASCII digits. Real DB integration completes customer orders under five invalid/blank enabled configurations. Warning test verifies only the allowlisted event is logged, once, with no configured value or validation details. |
| T04 | PASS local | Real integration completes a same-store paid READY order once through ENV PIN. Real browser types a generated leading-zero owner PIN into unchanged `#pickup-code-input` and observes 200, completed status and one outbox event. |
| T05 | PASS local | Wrong candidate produces the old generic 422; DB failure count/attempt audit increase. Browser correction in the same form uses a new request ID after definitive rejection and succeeds. No config existence/validity field in the error. |
| T06 | PASS local | Browser/API harness rejects anonymous and guest-cookie owner requests (401), rejects the bypass field in owner JSON (400), rejects public table verification using this candidate, and verifies anon RPC execution is denied. Server-only helper has one completion caller; no public/customer/login/webhook/table/recovery caller. |
| T07 | PASS local | Real foreign-store owner receives 404, forged same-store membership gets FORBIDDEN, original order remains READY. HTTP foreign-store attempt also receives 404. |
| T08 | PASS local | Dine-in submitted through takeaway branch is rejected and remains accepted. Public table verification does not use owner ENV. The normal dine-in branch is unchanged and strict schema rejects pickup/bypass fields there. |
| T09 | PASS local | Accepted, preparing, pending, expired/cancelled, reconciliation-held, stale-version, expired credential and completed states reject appropriately. READY+paid only completes. Existing DB credential/consume/ledger constraints remain enforced. |
| T10 | PASS local | Missing/invalid/nonexistent order IDs fail. API has explicit selected order path and rejects arbitrary store/owner/paid/ready/bypass fields. No auto-selection logic exists. |
| T11 | PASS local | Mixed customer/quick concurrent requests yield one fulfilled transition and one event/outbox; 12 collision same-key retries yield one completion. Same-key quick success replays after ENV disable. Existing 20-request/replay/rollback tests also pass. |
| T12 | PASS local | Five wrong guesses lock credential for 15 minutes; failed-key replay does not increment twice. Browser rotates three orders, ten request IDs and spoofed IP headers; eleventh attempt gets 429 and total DB failed attempts stay 10. Actor-wide counter has no order/IP/request suffix, so these changes cannot reset it. Caller-controlled forwarded IP is not trusted. |
| T13 | PASS local | Browser checks real customer private tracking status and null pickup after completion, owner history after reload/offline-online reconnect, and one existing `order.completed` outbox per order. This proves local polling/outbox semantics; hosted realtime transport delivery is not claimed. |
| T14 | PASS local | Enabled quick PIN still accepts the customer's proof in real integration and in the same unchanged browser form. Wrong/valid correction flow works for both methods. |
| T15 | PASS FIX01 / existing UI blocker | Typecheck, lint, 234 unit, 55 auth, 34 payment integration, 16 migration/owner-queue tests and browser smoke pass. Full UI suite has three unchanged revenue-banner failures, described below. No hosted/provider result claimed. |

## Secret isolation

`quick-pin-browser.mjs` scans the isolated `.next/static` JavaScript for both the generated test PIN and ENV variable names, checks every captured JSON response, captured server build/runtime logs and stored replay evidence. After form close/reload it checks that the owner page contains no configured PIN. The redacted artifact itself is scanned before writing. Unit tests verify invalid configuration never logs parsed values. No raw PIN is sent to SQL; only the existing keyed contextual HMACs and a transient server-only boolean enter the RPC. Audit/outbox/result bodies do not persist these inputs.

The owner types a candidate into the existing form as required; this is distinct from shipping the configured server secret to the browser. No config read endpoint, browser-prefixed ENV or frontend security decision was added.

## Unrelated UI failure and resolved test-run issues

The three failing tests are in `tests/ui/owner/daily-revenue-report.test.ts`: discrepancy warning, unallocated-adjustments notice and refund-support warning. `src/components/owner/reports/DailyRevenueReconciliationBanner.tsx:27` unconditionally returns null before the render body. Both files are unchanged from HEAD (`git diff --quiet` exit 0). Fixing this would change UI outside the task's permitted scope, so the issue is reported and no test is removed or weakened.

During development a disposable migration test caught a missing `regprocedure` cast; it was fixed before local migration apply. New integration fixtures first violated credential expiry ordering and later reused a claimed dine-in table; fixtures were corrected (older created_at for expired credential and a dedicated dine-in table), then the full 34-test payment suite passed. An isolated subset of an older mixed-order test relies on earlier fixtures and failed when filtered; the full suite passed. Browser harness setup initially used an HTTP return origin for a production build and a wrong claim URL; both harness settings were corrected and the final real browser acceptance passed. One lint run overlapped deletion of its isolated temp app and hit ENOENT; rerun after cleanup passed. None of these failed intermediate runs is represented as a pass.

## Release limits

This task's feature is verified locally. Staging/production remain unverified and disabled by default. The release gate lists migration drift, secret rollout/restart, hosted ACL/Auth/HTTPS/proxy and outbox delivery checks. No secret was activated in a real `.env` file, no linked migration was applied, and no push/merge/deploy occurred.
