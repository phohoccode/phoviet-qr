# KDS B01 QA report

## Local results

| Check | Result |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| `npm run build` | PASS |
| `npm run test:auth` | PASS, 90 tests |
| `npm run test:db` | PASS, 10 tests |
| `npx vitest run --config tests/unit/vitest.config.mts` | PASS, 319 tests |
| `npx vitest run --config tests/integration/vitest.config.mts tests/integration/orders/kds-b01.test.ts` | PASS, 5 tests with `KDS_TEST_HTTP_ORIGIN=http://127.0.0.1:3078` and a production build using local Supabase |
| Owner/order, C01, realtime, cash, billing and session regression subset | PASS, 91 tests across 10 files |
| Payment eligibility subset | PASS, 5 tests covering pending checkout, verified duplicates, mismatch/late evidence and mixed FIFO |
| Snapshot `EXPLAIN (ANALYZE, BUFFERS)` | PASS, 3.313 ms for 71 preparing rows |
| KDS startup bootstrap | PASS, local migration, `predev`/`prestart`, Auth sign-in, idempotency, store scope and owner-role rejection |

The KDS suite used local Supabase Auth, PostgreSQL 17 and private Realtime. It proved A/B/C concurrent claim progression, all three simultaneous preparing rows, B ready before A, strict FIFO continuation, duplicate command replay, C01 cancellation audit and broadcast, offline/online reconciliation, fallback polling, out-of-order hint deduplication, cross-store and owner-channel denial, direct table read/write denial, and device revoke/expiry.

## Remaining verification

The full integration run was interrupted and has no passing result. A filtered payment run that included the existing C04 payment-review test left an earlier accepted order in its shared fixture. FIFO returned that earlier order and the assertion expecting the newly paid order failed.

The production device, TV browser, physical display and hosted Supabase deployment are pending acceptance. Existing open channels use managed Realtime join-time authorization, so direct subscribers may receive minimal hints until the JWT expires. The kiosk client rechecks the grant on snapshots and on subscription renewal and clears its display on denial.
