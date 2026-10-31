# ORDER_CANCELLATION_C01 — QA matrix

Environment: local Supabase `http://127.0.0.1:15421`, isolated disposable fixtures, Node 22.13.1. No cloud or provider deployment.

| Requirement | Command/evidence | Result |
| --- | --- | --- |
| Clean additive migration | `tests/integration/orders/cancellation-c01-migration.test.ts` | PASS — full chain, rollback, source drift guard, CRLF replay, rerun, ACL and no historical rewrite |
| Accepted/preparing/ready business path | `tests/integration/orders/cancellation-c01.test.ts` | PASS — 8 tests; protected audit, original ticket/session/rounds and bill recomputation |
| Auth/validation route | `tests/auth/order-cancellation-c01.test.ts` | PASS — 4 tests; anonymous/guest, Origin, query, overposting, malformed input and error envelopes |
| Unit contract/realtime/voice | `tests/unit/orders/cancellation-c01.test.ts`; full unit suite | PASS — 3 focused tests; full unit suite 38 files/312 tests |
| Concurrent cancellation | C01 integration test | PASS — 60 same-key requests produce one transition, audit and outbox; retry returns original result; changed payload conflicts |
| Different keys/CAS | C01 integration test | PASS — one winner, one explicit already-cancelled/version conflict; cancel vs claim/ready/complete serializes |
| Session/settlement/receipt races | C01 integration test | PASS — checkout/confirm/close wins or cancellation wins without bill/receipt corruption; paid/closed order remains blocked |
| Rollback | C01 integration test with failing outbox trigger | PASS — order, version, audit and operation key remain unchanged; same command succeeds after fault removal |
| P02 pagination | C01 + existing P02 integration suites | PASS — loaded window preserved while cancelled row leaves queue and enters history; counts/cursor/FIFO remain correct |
| Owner realtime | `tests/integration/orders/cancellation-c01-realtime.test.ts` | PASS — private `order.cancelled`, 149/148-row retention, duplicate hint, publication failure with committed DB state, retry, reconnect and visibility recovery |
| Guest privacy | C01 integration test | PASS — cancelled status and updated bill visible only to authorized guest; internal reason/note is absent; foreign browser denied |
| Existing regressions | `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:auth`, `npm run test:db` | PASS — typecheck/build/lint; auth 15 files/82 tests; DB 2 files/9 tests |
| P02 realtime/payment/FIFO regressions | targeted P02 realtime/pagination and existing order/payment suites | PASS — P02 files 7 tests; order cancellation 8 tests; prior payment/FIFO suites retained |
| Billing/payOS/cash final regression | `npx vitest run --config tests/integration/vitest.config.mts tests/integration/billing/session-billing.test.ts tests/integration/payments/payments.test.ts tests/integration/payments/takeaway-cash-b02.test.ts tests/integration/payments/owner-cash-h01.test.ts` | PASS — 4 files/79 tests, final run 2026-10-31 |
| Production HTTP chain | `node scripts/order-cancellation-c01-http.mjs` | PASS — 10 cases; real local Auth, Origin, membership, route, RPC, bill, audit and replay |
| Gemini C01 rendering/resolver suite | `npx vitest run --config tests/ui/vitest.config.mts tests/ui/owner/dine-in-order-cancellation.test.ts` | PASS — 18 existing tests; does not validate missing-server-eligibility safety |
| Missing server eligibility UI contract | inspection of `order-cancellation-types.ts` and `DineInCancelOrderDialog.tsx` | FAIL — resolver can enable cancellation from status alone; confirmation also needs an eligibility gate. Gemini handoff/release blocker, backend still enforces every guard |
| Fixture preservation | read-only SQL after final regression | PASS — 300 `LOCAL-PAGINATION-V1` orders retained; no `P02 disposable`/C01 stores or C01 injected fault functions remain |

The full UI suite is not fully green because the same five pre-existing assertions fail in `daily-revenue-report.test.ts` (3) and `store-admission-control-card.test.ts` (2); those failures are unrelated to C01 and were present in the P02 baseline. C01 UI tests themselves pass in the suite.

## Evidence files

- `docs/reports/evidence/ORDER_CANCELLATION_C01_REALTIME.json`
- `docs/reports/evidence/ORDER_CANCELLATION_C01_HTTP.json`
- `docs/reports/ORDER_CANCELLATION_C01_CODEX_AUDIT.md`
- `docs/handoffs/ORDER_CANCELLATION_C01_API_CONTRACT.md`

