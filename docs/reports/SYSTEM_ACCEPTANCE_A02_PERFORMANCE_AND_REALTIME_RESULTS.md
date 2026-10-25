# SYSTEM ACCEPTANCE A02 — Performance & Realtime Results

## Measured artifacts available

FIX02 synthetic local benchmark (`docs/reports/evidence/SYSTEM_FIX_02_QUERY_BENCHMARK.json`, 20 iterations, 100k outbox / 100k exception-shape rows) recorded:

- F002 guest Voice: p95 **51.226 ms → 0.390 ms**, bounded sentinel page and composite partial index; p99 after 0.891 ms.
- F004 owner exceptions: p95 **18.265 ms → 0.099 ms**, order-leading partial index; p99 after 0.480 ms.
- F005 bill version: **NOT_MEASURED** after fixture lock/trigger conditions; no index claimed.

These are one local machine, warm-cache, synthetic-shape results, not production SLOs. The source migration for the indexes is absent from the current local catalog (catalog 27 vs source 22), so deployment and write/lock overhead remain blocked.

Historical Realtime artifacts (`REALTIME_I01_LOCAL_PRIVATE_BROADCAST.json`, `REALTIME_QA01_PRIVATE_BROADCAST.json`) recorded local PostgreSQL17/Supabase Realtime private-channel tests: 100 events, 0 errors, p95 hint latency 333–394 ms, burst100 no loss, expired JWT/rejoin/retry cases PASS. They are historical local evidence, not hosted proof. The current local catalog has no `pg_cron`, and `owner_enabled=false`.

The latest browser evidence (`docs/reports/evidence/REALTIME_QA01_BROWSER.json`) is **FAIL** at guest UI PIN input timeout. Therefore the current A02 pipeline cannot claim DB commit → outbox → publisher → private WebSocket frame → UI refresh, nor can it claim polling fallback and Voice UI acceptance on this source/fixture.

## Load and concurrency

Historical P6 artifacts include synthetic burst measurements and 20 same-key checkout retries, but they were run on earlier commits/fixtures and are not a current A02 20→50→100 virtual-client test with DB CPU, pool, lock, cold-start and error telemetry. A02 progressive load is **NOT RUN**. Do not infer capacity or SLA from the historical numbers.

## Voice

Source contracts retain a 3-second batch window (`src/features/voice/types.ts:39`), 12-second guest poll (`src/features/voice/guest-runtime.ts:26`), bounded speech queue/leader and redaction selectors. Unit/source tests pass, but browser audio, user-gesture enablement, device voice availability, multi-tab audible leader, reconnect dedupe and deployed Smart Voice are **BLOCKED/NOT RUN**. No fake speech or client success was introduced.

## Required performance rerun

After a fresh/reconciled local or staging DB is approved: capture EXPLAIN JSON and p50/p95/p99 for F002/F004/F005 on the same dataset; run bounded 20→50→100 synthetic clients without provider money; capture outbox age/retry, Realtime frame timestamps, polling requests/min, voice queue/drop counters, error rate, pool/lock and cleanup counts. Stop on cross-tenant leak, duplicate ticket/payment, unbounded retry or target mismatch.
