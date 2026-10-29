# API Performance P01 — optimization plan

## Priority batches

| Batch | Scope | Expected benefit | Risk/trade-off | Rollback |
|---|---|---|---|---|
| A (done) | Coalesce owner ordering settings read and share one snapshot. | Initial settings GET: 3 -> 1, two redundant RPC/auth/serialization paths removed. | Parent/card state synchronization must preserve CAS version. | Revert the six owner settings files and regression tests together. |
| B | Add sanitized request metrics aggregation for operation, status and duration percentiles. | Makes p50/p95/p99 and error-rate decisions reproducible. | Metrics storage/cardinality and privacy review. | Disable the new metric sink; keep existing trace allowlist. |
| C (local baseline done; staging deferred) | Production Chromium owner tabs + guest PIN/Quick/menu/cart, desktop/mobile cold/warm three repeats; separate HTTP/controller 1/5/20/50 matrix. | Identifies actual request shapes/latency before DB tuning; not 50 full browser devices. | No historical captured-report scale/provider/field-vitals proof; staging requires access. | Stop disposable runner and remove scoped fixtures. |
| D | EXPLAIN (ANALYZE, BUFFERS) representative RPCs on disposable DB data. | Evidence-based index/projection/RPC tuning. | Index write amplification and lock risk. | Forward-only migration only after review; do not apply remotely. |
| E | Hosted/staging realtime and reverse-proxy benchmark. | Separates browser, Next, Supabase and proxy latency. | Requires approved staging access. | No production change; revert only staging config if explicitly approved. |

## Guardrails

Do not cache owner/store/table/session/financial responses across scopes. Do not retry non-idempotent order/payment creation without its original idempotency key. Do not shorten realtime fallback, skip authorized snapshots, alter locks/FIFO or weaken webhook/payment verification.

## SLO proposal after evidence

Set per-journey SLOs only after three or more like-for-like runs per cold/warm condition and supported concurrency. Candidate acceptance gates are a zero duplicate initial settings GET, no increase in 4xx/5xx or 429 rate, no stale CAS update, and no regression in protected payment/session/realtime suites. Numeric latency budgets remain **NOT SET** until baseline data exists.

## Provisional measured-path budget and rollback triggers

For the Settings journey only, enforce **one ordering GET per entry**, including mobile/desktop, initial navigation and later SPA entry. Allow a new GET for a later visit and an explicit GET on version-conflict recovery; these are not duplicates. Ordering-body budget for the exact benchmark fixture is **366 bytes/entry** (previous 1,098). This byte value is a fixture regression check, not a contract limit for future fields.

The observed desktop warm median is 371.05 ms and emulated-mobile warm median 575.01 ms, with only three independent repeats and a retained 300 ms presentation floor. Proposed staging investigation trigger: a matched-run median >20% above its own fresh staging baseline in two consecutive three-run groups. This is an operational noise allowance, not a guaranteed user-facing SLO; establish device/network-specific p95 targets after >=20 independent samples. Do not compare production directly to these local milliseconds.

At 20 local clients, the fixed ordering per-run request p95 was 122.32–180.92 ms. At 50 clients it was 328.25–441.57 ms. A provisional local non-regression trigger is the maximum recorded p95 for that exact matrix, plus 20% noise allowance, in two consecutive matched groups; use this only to investigate a change, not assert capacity. Any new unexpected 5xx/429 in the same Settings workload, duplicate initial GET, stale CAS regression, cross-store leak, double claim/order/payment or failed correctness suite is an immediate rollback/release stop.

No absolute latency budget is assigned to unmeasured providers or journeys. First measure authenticated table/queue/menu/guest/Reatime current baseline with [runtime runner](../../scripts/api-performance-p01-runtime.mjs); preserve rate limits and bounded think time. The recorded order-create 429 from a compressed test is legitimate limiter evidence, not an application failure to suppress.

## Safe staging rollout proposal (not executed)

1. Integrate only reviewed source/tests; keep API/SQL/config unchanged. Record the release commit, image digest and existing rollback image.
2. In an explicitly authorized isolated staging store, repeat Settings desktop/mobile cold/warm three times, then the 1/5/20/50 matrix with real Auth and disposable data. Capture sanitized request count/status/bytes, latency distribution and DB resources.
3. Exercise PIN/Quick/location, A/B claim, FIFO, paid-occupied explicit close, takeaway paid-before-prepare, pickup and revenue accuracy using the current QA matrix. Observe real publisher/reconcile health through read-only deployment diagnostics.
4. Apply the rollback triggers above. Revert the six owner settings/dashboard files and paired regression tests together if the source change causes a regression. Redeploy the previous known image through the existing release process only after separate deployment authorization. No DB rollback or rate-policy change is needed.
