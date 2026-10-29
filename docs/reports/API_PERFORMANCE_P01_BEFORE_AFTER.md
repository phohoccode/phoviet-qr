# API Performance P01 — before / after

[Raw evidence](evidence/API_PERFORMANCE_P01_BENCHMARK.json) reports PASS. The [methodology](API_PERFORMANCE_P01_BASELINE_BENCHMARK.md) uses real local production builds and the same fixture.

## Duplicate requests

All 12 browser entries per phase reproduced **3 GETs before → 1 GET after**, including desktop/mobile and cold HTTP/warm SPA. Ordering response bodies dropped from **1,098 → 366 bytes per entry**, a 66.7% reduction in requests and ordering-body bytes. This excludes headers and other dashboard requests.

The HTTP matrix dropped **684 → 228 GETs**, with all responses 200. Including browser entries, server traces dropped **720 → 240**. The endpoint contract, auth checks, RPC implementation and rate limits were unchanged.

## Browser timing

Median of three repeats, ms:

| Condition | Before | After |
|---|---:|---:|
| Desktop cold HTTP | 788.57 | 776.63 |
| Desktop warm SPA | 372.34 | 371.05 |
| Mobile cold HTTP | 3,782.89 | 3,716.79 |
| Mobile warm SPA | 560.53 | 575.01 |

Three repeats support descriptive medians, not p95/p99 or a significant UI speed claim. Mobile warm timing increased 14.48 ms in this sample. The existing 300 ms presentation delay remains. The dependable improvement is removal of two redundant requests per entry.

## Bounded HTTP timing

Median of the three per-run journey p50 values, ms. Journey timing includes the full modeled fanout before and the single request after.

| Concurrent owners | Requests before / after (three runs) | Journey p50 before | Journey p50 after |
|---:|---:|---:|---:|
| 1 | 9 / 3 | 42.63 | 18.43 |
| 5 | 45 / 15 | 162.89 | 52.23 |
| 20 | 180 / 60 | 500.07 | 123.56 |
| 50 | 450 / 150 | 935.92 | 405.93 |

At 20 clients, per-run request p95 ranges were 281.66–423.33 ms before and 122.32–180.92 ms after; at 50 clients, 577.73–723.99 ms before and 328.25–441.57 ms after. Smaller per-run samples omit p95. These closed-loop local bursts do not establish production throughput or SLOs.

## Database

Median outer RPC execution was 3.843 ms before and 3.204 ms after, with 794 shared hits and zero shared reads per sample in both phases. The RPC itself was not optimized. Post-burst lock-waiter/deadlock counts were zero; connection counts were 19–30 before and 30–32 after. Shared DB pool retention and sequential phases make these resource snapshots unsuitable as peak-capacity evidence.

## Resource samples, not capacity

At the 50-client post-burst checkpoint, Next cumulative CPU was 11.391 s before / 7.281 s after, working set 270.80 / 173.72 MiB, and private memory 274.90 / 174.73 MiB. PostgreSQL container CPU was 0.81% / 0.94%, memory 279.1 / 287.5 MiB. These are cumulative or post-burst observations, not CPU per journey or peak memory; the shared DB cache/pool warmed between phases. They do **not** establish a DB CPU/RAM reduction.

Per-run p99 is omitted after the fix: the largest burst contains only 50 requests. Baseline bursts contain 150 because they reproduce triple fanout; comparing their p99 to an unsupported after p99 would mislead. No confidence interval or statistical significance is claimed.

## Additional current baseline (unchanged paths)

[Runtime JSON](evidence/API_PERFORMANCE_P01_RUNTIME.json), [runner](../../scripts/api-performance-p01-runtime.mjs): isolated Next production HTTPS, real local Auth/PostgREST/DB, 50 owners/tables, 200 menu items. Eight scenarios × four concurrency levels × three repeats = **96 runs, 1,824 requests**, all expected 200/201. Warm server/DB; no browser/device or provider latency in this matrix. These paths were not optimized, so there is no fabricated before/after comparison.

Latency below is median of three per-run p50 values; p95 is the min–max of the three 50-client per-run values. Body sizes are rounded representative bytes per response. Queue/report fixtures have no historical completed/captured orders at measurement time.

| Path | p50 ms: 1 / 5 / 20 / 50 clients | 50-client p95 range ms | Body bytes |
|---|---|---|---:|
| Owner queue | 30.37 / 47.53 / 143.59 / 305.49 | 307.39–540.15 | 232 |
| Owner tables | 64.81 / 84.13 / 237.88 / 592.07 | 635.95–681.62 | 58,171 |
| Owner QR | 24.90 / 39.18 / 141.50 / 298.79 | 288.03–336.49 | 20,043 |
| Owner menu | 42.42 / 61.79 / 167.23 / 413.95 | 500.27–533.49 | 66,692 |
| Daily revenue | 25.87 / 40.32 / 135.99 / 412.79 | 354.08–453.22 | 784 |
| Guest menu | 32.88 / 41.52 / 102.69 / 234.28 | 257.12–286.34 | 56,878 |
| Guest QR resolution | 9.06 / 16.57 / 70.60 / 168.71 | 160.88–178.31 | 592 |
| Dine-in create | 24.68 / 46.69 / 132.71 / 266.58 | 322.97–740.72 | 1,178 |

Each scenario has 228 requests. The raw artifact records per-burst wall time, bytes, statuses and resource checkpoints; `requests / wallMs × 1000` yields closed-loop burst throughput. That is not sustainable RPS. All recorded post-burst lock waiters/deadlocks are zero; transient contention is unmeasured. Create experiments include natural 61-second gaps so cumulative guest requests do not exceed the unchanged limiter. The earlier 429 attempt is retained separately.

Current outer RPC plans (three rollback-wrapped repeats): ordering execution median 3.669 ms (801–803 buffer hits, zero reads); public menu median 2.304 ms (543 hits, zero reads). Nested plans and query-level row estimates are **NOT MEASURED**; no index change is justified by these outer nodes.

## Browser journey baseline

`API_PERFORMANCE_P01_JOURNEYS.json` records **54 production-build Chromium samples** against disposable local data: 30 owner tab samples and 24 guest samples, each across desktop/emulated mobile and cold/warm conditions, with three repeats. Owner samples cover Orders → Tables → Menu → Reports → Settings; guest samples cover QR menu, PIN_REQUIRED or QR_QUICK authorization, item detail, add to cart, open/close cart. The runner records sanitized waterfall method/route/status/timing/body bytes only. An expected pre-authorization `GET /api/public/table-sessions/current/bill` 403 is retained as a correct privacy boundary; other requests must succeed. This is a current baseline for unchanged paths, not an A/B result. Exact per-sample data and limitations are in [journey evidence](evidence/API_PERFORMANCE_P01_JOURNEYS.json).

## Realtime request/min observations

Same [runtime artifact](evidence/API_PERFORMANCE_P01_RUNTIME.json): **60 windows** = 1/5/20/50 clients × three repeats × five modes. Each client owns one production SnapshotController and actual private Supabase socket. Live and outage windows include one real domain change. Windows are approximately seven seconds (offline 1.2 s), not sustained one-minute loads. Counts begin after a 300 ms transition settling period, so resume rows exclude initial reconnect reads.

| Clients in one store | Live: requests/client/window | WS outage | Hidden / offline | Resume total requests across clients, three runs |
|---:|---:|---:|---:|---|
| 1 | 1 | 1 | 0 / 0 | 0 / 0 / 0 |
| 5 | 1 | 1 | 0 / 0 | 0 / 0 / 0 |
| 20 | 1 | 1 | 0 / 0 | 15 / 15 / 13 |
| 50 | 1 | 1 | 0 / 0 | 83 / 82 / 86 |

Live/outage normalized per-client request/min is 8.42–8.51; multiply by client count for the store aggregate (e.g. roughly 424/min at 50 clients in this artificial one-event window). Resume at 50 clients is 14.46–15.14 normalized/client/min, reflecting reconnect/scheduler churn rather than steady state. This variation is reported, not hidden behind an overall PASS. All live/outage versions converged, all responses were 200, and max in-flight snapshot was one per controller. Two independent same-owner controllers/sockets also joined and read successfully. Full dashboard request/min, prolonged churn and mounted OS multi-tab lifecycle remain **NOT MEASURED**.
