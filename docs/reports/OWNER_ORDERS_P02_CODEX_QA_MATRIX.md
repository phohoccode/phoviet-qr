# Owner Orders P02 — Codex QA matrix

| Area | Command/evidence | Result |
| --- | --- | --- |
| Local seed | `node scripts/seed-order-pagination-local.mjs` | PASS — 100 rows in each of queue/history/exceptions; cursor and detail verification passed |
| Type safety | `npm run typecheck` | PASS — route types generated, `tsc` clean |
| Lint | `npm run lint` | PASS — zero errors/warnings |
| Production build | `npm run build` | PASS — Turbopack compiled all routes, including `/api/owner/orders/sync` |
| Unit regressions | `npx vitest run --config tests/unit/vitest.config.mts` | PASS — 37 files, 309 tests, including 7 cache tests, order validation, realtime and voice |
| Pagination integration | `npx vitest run --config tests/integration/vitest.config.mts tests/integration/orders/p02-pagination.test.ts` | PASS — 6 tests; exact counts for 0/1/49/50/51/150/501, cursor rejection, 150-row retention, >50 delta drain, and insert during paging |
| Realtime integration | `... tests/integration/orders/p02-realtime.test.ts` | PASS — 150 rows retained across 20 updates, 20 private hints, reconnect and visibility recovery; 20 summaries transferred |
| Payment regressions | targeted webhook and cash-confirmation tests | PASS — paid/cash orders are removed from the exceptions window and totals decrement |
| Order/FIFO regressions | `npx vitest run --config tests/integration/vitest.config.mts tests/integration/orders/orders.test.ts` | PASS — 19 tests, including 60 simultaneous holder orders, ticket uniqueness, rollback, cross-store access and exclusive session closure |
| DB/auth suites | `npm run test:db`; `npm run test:auth` | PASS — 9 DB and 78 auth tests, including sync-route authorization/origin/manifest checks |
| UI P02 tests | `npx vitest run --config tests/ui/vitest.config.mts tests/ui/owner/owner-orders-p02-pagination.test.ts` | PASS — 14 tests |
| Before/after benchmark | `docs/reports/evidence/OWNER_ORDERS_P02_BEFORE.json`, `OWNER_ORDERS_P02_AFTER.json`, `OWNER_ORDERS_P02_REALTIME.json` | PASS — initial responses include exact totals; unchanged 150-row sync transfers zero summaries; 20-row update transfers only 20 summaries; 400 ms client-delay sample recorded |

The full UI suite run recorded 506 passing and five failing tests in `tests/ui/owner/daily-revenue-report.test.ts` and `tests/ui/owner/store-admission-control-card.test.ts`. Those same five failures were reproduced on HEAD; see `evidence/OWNER_ORDERS_P02_HEAD_UI_BASELINE.txt`. They are outside this data-layer change; this report does not claim a green full UI suite.

## Measurement method and limits

Node 22.13.1, local Next production server and local Supabase, 501 orders per view (1,503 total), mixed type/status and equal creation timestamps. Initial-page latency uses 20 samples/view with p50/p95. Successive paging uses 3 samples; unchanged 150-row sync and count-via-limit1 use 5. A 20-row update and a 400 ms simulated client delay use one sample each; no p95 is claimed for those. Bytes are uncompressed JSON bodies, not TLS/wire cost. Disjoint disposable fixtures isolate tests from the 300 user-requested orders.

Before/after evidence establishes reduced refresh payload and retained rows, not a universal latency improvement. The first-page response grows because exact count, scoped encrypted cursors and summary revisions are now supplied. Each load-more appends through one page read plus bounded sync before atomic commit. Mobile scrolling/paint and real gateway behavior are outside these API-layer measurements.

## Execution caveats

- A combined integration run was interrupted after making no progress report; standalone P02 pagination, realtime and targeted payment tests subsequently passed. Earlier full `payments.test.ts` evidence recorded all 38 passing tests; the final rerun targeted the changed webhook assertion. The cash file's final rerun targeted the changed confirmation assertion (1 passed, 17 intentionally skipped).
- Latest local definitions of `p3_owner_orders_execute` and `p02_owner_orders_sync` were reapplied and their bodies verified against the migration before the final integration reruns.
- An attempted fresh disposable-database migration replay stopped at the existing HF01 prerequisite, `enable Supabase Storage before applying bucket migration`. The user's database was not reset. Full fresh replay is not claimed as passed.

