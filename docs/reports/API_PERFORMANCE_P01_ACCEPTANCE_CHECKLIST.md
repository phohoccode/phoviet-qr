# API Performance P01 — acceptance checklist

| Acceptance item | Status | Direct evidence / limit |
|---|---|---|
| Actual frontend/API inventory | PASS with explicit gaps | `INVENTORY.json`: 281 source files, 42 route files / 53 method routes, 171 effect/timer/listener/subscription entries; dynamic URL/SQL dispatch and generated internals remain gaps |
| At least 20 critical paths prioritized | PASS | 20 journeys in [full audit](API_PERFORMANCE_P01_FULL_AUDIT.md), plus 35 concrete call-graph entries; production frequency-weighted numeric score is unavailable |
| Like-for-like baseline/after for changed path | PASS | `BENCHMARK.json`: 12 browser entries/phase and 12 HTTP bursts/phase; 3 -> 1 GET, all 200, same local fixture/build method |
| No duplicate order/payment/claim; FIFO preserved | PASS local | `QA.json` cross-mode 22 cases, integration 204, payment/browser suites; external provider latency not measured |
| No private cross-owner/store/session/guest leak | PASS local | Auth/DB/integration/Realtime/Quick-PIN/receipt-isolation cases; hosted verification not measured |
| Realtime + fallback, no request storm | PASS scoped local | `RUNTIME.json`: 60 observations, real private WS, live/outage converge, hidden/offline zero reads, max one in-flight; whole-dashboard/min and sustained churn not measured |
| DB/index changes benchmarked/security reviewed; no remote apply | PASS | No DB/index change implemented; read-only `DB_AUDIT.json`, outer plans only; nested plans and deployed catalog not measured |
| Typecheck/lint/build and relevant regressions | PASS | `QA.json`: typecheck/lint/build, unit 244, UI 466, auth 55, DB 9, integration 204, HTTP 13, cross-mode 22 and browser groups |
| Correctness vs optimization vs deployment ops distinguished | PASS | Findings/status in full audit, deferred candidates and separate release gates |
| No deploy/push/merge/production mutation | PASS | Scope snapshot, release gate, working-tree review; no hosted deployment session |

Evidence filenames above have prefix `docs/reports/evidence/API_PERFORMANCE_P01_`. The local Settings fix is ready for review. Broader audit and staging/production remain conditional on the explicit measurement prerequisites in the reports; no loopback result is a production capacity guarantee.
