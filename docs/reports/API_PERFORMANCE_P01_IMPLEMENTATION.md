# API Performance P01 — implementation

## Completed source changes

1. `src/components/owner/use-owner-dashboard-data.ts`
   - Keeps the settings read in the dashboard lifecycle.
   - Reuses an in-flight `fetchOrderingSettings()` promise during Strict Mode effect replay and fast tab re-entry.
   - Keeps cancellation and the existing 300 ms presentation delay.

2. `src/components/owner/OwnerShell.tsx`
   - Passes the shared `orderingSettings` snapshot to `StoreAdmissionControlCard` and `TableOrderingModeCard`.
   - Publishes successful mutation/conflict-refresh results back to the dashboard state.

3. `src/components/owner/settings/StoreAdmissionControlCard.tsx` and `use-store-admission.ts`
   - Accept an optional server snapshot and callback.
   - Skip the card-owned mount GET when the parent supplies `ordering` (including a loading `null` sentinel).
   - Publish PATCH and 409-refresh responses without changing payload/status/error contracts.

4. `src/components/owner/settings/TableOrderingModeCard.tsx` and `use-table-ordering-mode.ts`
   - Consume the parent snapshot and retain standalone-card behavior when no snapshot prop is supplied.
   - Publish successful/conflict-refreshed snapshots so CAS versions remain shared.

5. `src/components/customer/payment/PaymentStatusPanel.tsx`
   - Restored the expired-payment retry button's `disabled`, spinner and label behavior. This removes lint warnings and restores the existing UI contract; it does not change payment verification or retry identity.

6. `src/components/owner/reports/DailyRevenueReconciliationBanner.tsx`
   - Removed an unreachable `return null` so an actual reconciliation warning renders. No aggregation or financial authority changed.

7. `tests/unit/clean-arch-b01-hooks.test.ts`
   - Added regression coverage for one dashboard read, in-flight replay coalescing, shared CAS versions, failed-read dedupe and conflict refresh publication.

## Contract/security review

`GET/PATCH /api/owner/settings/ordering` remains unchanged. The route still performs `requireApiOwner`, exact-origin validation for PATCH, strict Zod validation, `withApiTrace`, service-role RPC `p6_ordering_execute`, store binding and no-store upstream fetch. No RLS, rate limit, FIFO, table-session, QR Quick/PIN, payment, webhook or realtime authority was bypassed.

## Deferred work

No SQL/index/migration change was needed for this client duplicate. The [local A/B benchmark](API_PERFORMANCE_P01_BEFORE_AFTER.md) measures browser requests, bounded 1/5/20/50-client HTTP bursts, outer RPC plans and post-burst resource snapshots. Nested DB plans, peak pool pressure, hosted realtime fanout, payload compression, staging and production benchmarks remain unmeasured.

## Reproducible audit instrumentation

No runtime application instrumentation or new dependencies were added. The following local scripts are review artifacts, separate from the six-file feature fix:

| Script | Purpose and output |
|---|---|
| `scripts/api-performance-p01-inventory.mjs` | AST routes/callers/entrypoints/dynamic imports/server actions + migration function inventory -> `INVENTORY.json` |
| `scripts/api-performance-p01-db-audit.mjs` | Read-only verified-local catalog, RLS/grants/indexes/stats/cron -> `DB_AUDIT.json` |
| `scripts/api-performance-p01-benchmark.mjs` | Two isolated production builds, six-file HEAD/current A/B, real DB/Auth, Chromium and HTTP matrix -> `BENCHMARK.json` |
| `scripts/api-performance-p01-qa.mjs` | Existing installed CLIs serially; sanitized result/count/case ledger + browser hashes -> `QA.json` |
| `scripts/api-performance-p01-runtime.mjs` | Isolated production HTTPS, eight HTTP scenarios, private WS/controller matrix, outer plans, scoped cleanup -> `RUNTIME.json` |
| `scripts/api-performance-p01-journeys.mjs` | Isolated production HTTPS Chromium owner tabs and guest menu/PIN/Quick/cart, sanitized network summaries -> `JOURNEYS.json` |

JSON names above have prefix `docs/reports/evidence/API_PERFORMANCE_P01_`. Source/test hashes and branch/HEAD/status are in `SCOPE.json`; it is an after-edit snapshot, not a fabricated pristine-before snapshot. The controlled baseline reconstruction and its ordering/cache limitations are documented in [method](API_PERFORMANCE_P01_BASELINE_BENCHMARK.md).

No DB schema/index/lock change was proposed as implemented. The deferred table two-RPC and menu/category-read candidates need nested/query-equivalence evidence before another source batch. Restoring existing responsive classes in `TableOrderingModeCard.tsx` and the two UI correctness changes remains explicitly separate from the request-count result.
