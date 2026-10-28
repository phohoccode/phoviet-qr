# TABLE SESSION LIFECYCLE FIX01 — QA evidence

Runtime target for database checks: local Supabase/Docker (`http://127.0.0.1:15421`), Node 22, disposable fixture data. No mock database was used for lifecycle tests.

| Check | Command | Result |
|---|---|---|
| Migration apply | `supabase migration up --local` | PASS — `20261028000100_table_session_lifecycle_fix01.sql` applied; `supabase migration list --local` shows local version and no remote version was changed |
| Lifecycle DB matrix | `npx vitest run --config tests/integration/vitest.config.mts tests/integration/table-session-lifecycle.test.ts` | PASS — 6/6 |
| Existing PIN DB regression | `npx vitest run --config tests/integration/vitest.config.mts tests/integration/table-pin.test.ts` | PASS — 7/7 |
| Settlement/QR/exclusive regressions | `npx vitest run --config tests/integration/vitest.config.mts tests/integration/billing/session-billing.test.ts tests/integration/qr-sessions.test.ts tests/integration/phase2-flow.test.ts` | PASS — 39/39 |
| Owner lifecycle view model | `npx vitest run --config tests/ui/vitest.config.mts tests/ui/owner/table-session-lifecycle.test.ts` | PASS — 19/19 |
| Type safety | `npm run typecheck` | PASS — route type generation and `tsc --noEmit` |
| Codex-owned lint scope | `npx eslint` on lifecycle route/service/validation/adapter/contracts/test | PASS — 0 errors/warnings |
| Broad integration | `npx vitest run --config tests/integration/vitest.config.mts` | 188/189 passed; 1 unrelated pre-existing failure in `tests/integration/reports/daily-revenue.test.ts` (`netCollected` expected 777, received 25467) |
| Full repository lint | `npm run lint` | BLOCKED by existing Gemini-owned UI changes: `TableBillSettlementSheet.tsx:1410,1412` explicit `any` and `tests/ui/owner/table-session-lifecycle.test.ts:43` explicit `any` |
| Browser contract smoke | `node tests/integration/table-session-lifecycle-browser.mjs` / `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX01_BROWSER_E2E.json` | FAIL at UI1: browser reaches the active-empty action but the Gemini-owned assertion expects stale copy `Kết thúc phiên cho ...?`; backend/UI case contract needs alignment |

## Lifecycle test coverage

- Active empty session closes without a 0đ settlement, writes one lifecycle audit row, replays the same request, and opens a different session/PIN.
- Expired empty session closes after the server observes expiry; the new session gets a new future expiry and the old TTL is not extended.
- A session with a real accepted order, claim, order request, and immutable line snapshot rejects close-empty with `SESSION_HAS_ORDERS`; the order and session remain intact.
- A payment intent on that session is rejected as `PAYMENT_PENDING` before any close mutation.
- A stale command after another tab closed the session returns `SESSION_ALREADY_CLOSED` with current status details.
- Two concurrent close-empty commands produce one success, one `SESSION_ALREADY_CLOSED`, and one audit row.
- The exact database expiry boundary (`code_expires_at = clock_timestamp()`) is treated as expired.

## Limits

The broad integration result is not an all-green release result because of the daily-revenue failure unrelated to this migration and the existing full-lint failures in Gemini-owned files. Staging/production, linked Supabase, hosted cron, and payOS were not run or modified. Browser acceptance reached UI1 but stopped on a Gemini-owned copy assertion. Those gates remain open for release review.
