# API Performance P01 — baseline benchmark

Measured 2026-10-29, 13:37–13:41 UTC. [Raw evidence](evidence/API_PERFORMANCE_P01_BENCHMARK.json), [runner](../../scripts/api-performance-p01-benchmark.mjs).

## Method

Two isolated Next production builds used the same local Docker Supabase, host and disposable data: one store, 50 owners, one table and 200 menu items. The baseline restores only the six owner settings files from HEAD `e16dfcc02becf420c9537601d337b17fbcd46557`; the other source matches the working tree. Node 22.13.1, Chromium 156.0.8078.4. Each phase runs first baseline, then fixed code, without randomization; cache/order effects limit latency comparisons.

Each desktop/mobile condition has three browser repeats. Cold HTTP clears the browser cache after login; warm SPA clicks Settings from Orders. Mobile uses 390×844, 4× CPU slowdown, 80 ms latency, 1.5 Mbps download and 750 Kbps upload. These are emulated conditions. `visibleMs` waits for the admission-card heading; cold navigation also waits for network idle. It is not a complete interactivity metric.

The bounded HTTP test models settings fanout: one request followed by two parallel card requests before, one request after. It runs three bursts at 1/5/20/50 concurrent authenticated owners. This is not 50 full browser devices or a sustained capacity test. Authentication, RPC, DB and rate limits are real and unchanged; all measured responses were 200.

## Baseline

| Browser condition | GETs per entry (all three runs) | Median visible ms | Ordering response-body bytes per entry |
|---|---:|---:|---:|
| Desktop cold HTTP | 3 | 788.57 | 1,098 |
| Desktop warm SPA | 3 | 372.34 | 1,098 |
| Mobile cold HTTP | 3 | 3,782.89 | 1,098 |
| Mobile warm SPA | 3 | 560.53 | 1,098 |

Across the HTTP matrix the baseline issued 684 GETs, all 200. The 12 browser entries issued another 36 GETs. The server recorded 720 successful ordering traces.

## DB and resource interpretation

Three rollback-wrapped outer `EXPLAIN (ANALYZE, BUFFERS)` calls measured baseline RPC execution at 3.307–6.084 ms (median 3.843 ms), each with 794 shared hits and zero shared reads. The outer Result node does not expose nested query plans. The extension `pg_stat_statements` is installed, but per-journey statement attribution was not collected.

Post-burst samples showed zero lock waiters/deadlocks and 19–30 DB connections. They do not measure transient peaks. Next CPU values are cumulative process seconds; Docker CPU is sampled after the burst. Pool retention and shared DB cache prevent direct before/after capacity conclusions.

Only local results are claimed. See [before/after](API_PERFORMANCE_P01_BEFORE_AFTER.md) for the fixed-code comparison and [release gate](API_PERFORMANCE_P01_RELEASE_GATE.md) for cleanup and release limits.

## Broader current-path baseline

`node scripts/api-performance-p01-runtime.mjs` completed on the same host against local Docker Supabase, with a separately generated fixture (50 owners, 50 Quick tables, 200 items). It builds an isolated production copy and uses a loopback HTTPS proxy with an ephemeral certificate, preserving production APP_BASE_URL validation. It neither reads `.env.local` nor contacts payOS. Seven read scenarios and dine-in create run at 1/5/20/50 concurrency, three times each: 96 runs, 1,824 expected-success responses. The server/DB is warm; guest cookies are genuinely server-issued but sent explicitly by Node. Queue/report fixtures are empty of historical paid data, so report-scale latency remains unmeasured.

The runner then uses unchanged production SnapshotController code, actual Supabase private channels and real domain events for live/outage/hidden/offline/resume at the same client matrix. The 60 short observations and two same-owner controllers are not 50 mounted browser devices. Counts exclude a 300 ms transition period, so resume totals cannot prove total reconnect request cost. See [raw runtime](evidence/API_PERFORMANCE_P01_RUNTIME.json) and [metrics/limits](API_PERFORMANCE_P01_BEFORE_AFTER.md).

Earlier runtime attempts failed on HTTP configuration (`GET /api/owner/tables` returned 500) and the order-create rate limit (429 instead of 201). The former led to real local HTTPS; the latter led to natural 61-second gaps between order-create groups. Neither application checks nor rate budgets were weakened. Superseded attempt artifacts were moved out of `docs` during cleanup; the successful run remains in the raw runtime evidence above. Successful cleanup was independently checked: zero P01 benchmark/runtime stores/users and original `owner_enabled=false` restored.
