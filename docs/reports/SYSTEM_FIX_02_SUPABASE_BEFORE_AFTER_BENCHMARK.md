# SYSTEM FIX 02 — Supabase Before/After Benchmark

All measurements are local-only synthetic benchmarks. They are reproducible evidence for query shape, not production capacity claims.

## Setup

| Field | Value |
|---|---|
| Commit | `1dbdee8737b61805469db8c126c40b1f6d880a32` plus uncommitted FIX02 patch |
| Target | dedicated local Supabase project `qr-ordering-p1c02-local`, loopback DB port 15422 |
| Dataset | F002: 100,000 outbox rows, 50,000 target aggregate rows; F004: 50,000 exception + 50,000 non-exception order rows |
| Fixture | generated UUIDs/rows only, no customer/payment data |
| Runs | 20 iterations for p50/p95/p99; `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` one-shot plans |
| Cleanup | marker-based delete; verified orders/order_items/outbox/table_sessions = 0 |
| Raw artifact | [`SYSTEM_FIX_02_QUERY_BENCHMARK.json`](E:/Project/QR-Ordering-PV/docs/reports/evidence/SYSTEM_FIX_02_QUERY_BENCHMARK.json) |

## F002 — guest Voice outbox

Query shape before:

```sql
select count(*) from public.outbox_events
where aggregate_id = :aggregate_id
  and topic in ('order.accepted','order.ready')
  and created_at >= clock_timestamp() - interval '120 seconds';

select id, topic, aggregate_id, version, created_at
from public.outbox_events
where aggregate_id = :aggregate_id
  and topic in ('order.accepted','order.ready')
  and created_at >= clock_timestamp() - interval '120 seconds'
order by created_at, id
limit 100;
```

Before the patch, the combined exact-count-plus-page path measured p50 **44.905 ms**, p95 **51.226 ms**, p99 **51.276 ms**. The one-shot plans used parallel sequential scans and top-N sorting; the count alone used 3,468 shared-hit blocks and the page 3,455.

After the patch, the query shape is one bounded page:

```sql
select id, topic, aggregate_id, version, created_at
from public.outbox_events
where aggregate_id = :aggregate_id
  and topic in ('order.accepted','order.ready')
  and created_at >= clock_timestamp() - interval '120 seconds'
order by created_at, id
limit 101;
```

The code returns the first 100 rows and uses row 101 only as overflow evidence. With the measured partial index `(aggregate_id, created_at, id) WHERE topic IN (...)`, p50 was **0.206 ms**, p95 **0.390 ms**, p99 **0.891 ms**. The one-shot bounded plan used an index scan and stopped at the sentinel. Exact count remained a sequential scan after the index, which is why removing exact count is part of the fix.

Observed local improvement for this dataset: p95 `51.226 → 0.390 ms`. This does not establish hosted p95, CPU, pool or capacity behavior.

## F004 — owner exception page

Query shape:

```sql
select id, store_id, status, created_at
from public.orders
where store_id = :store_id
  and status in ('pending_payment','payment_exception')
order by created_at desc, id desc
limit 51;
```

Before: p50 **14.807 ms**, p95 **18.265 ms**, p99 **18.798 ms**, parallel sequential scan plus top-N sort over 50,000 exception rows. The initial status-leading candidate was not selected by the planner for the measured sort shape.

After: partial order-leading index:

```sql
create index orders_owner_exceptions_order
on public.orders(store_id, created_at desc, id desc)
where status in ('pending_payment','payment_exception');
```

After p50 **0.024 ms**, p95 **0.099 ms**, p99 **0.480 ms**; plan was a bounded index scan in requested order. The index was temporary local benchmark state and was dropped after measurement. The forward migration is an artifact only.

## F005 — bill version

**NOT MEASURED / DEFERRED.** A synthetic dine-in fixture insert hit local transaction/constraint lock conditions. The transaction was terminated safely and all synthetic rows were verified absent. No bill-version index or query rewrite was applied. A fresh DB built from the reconciled migration tree is required before comparing:

- current `p5_bill_version` table-session scan using `orders_session(store_id, table_session_id, ...)`;
- a session-leading index or a server-side store predicate;
- settlement/receipt lock waits and bill-version correctness.

## F003 — receipt audit

**NOT MEASURED / DEFERRED.** No retention policy, cleanup cadence, legal requirement or operator approval is present. No index, delete, cron or data-retention change was applied.

## Measurement limits

- warm local cache and one machine;
- no `pg_stat_statements`, DB CPU, connection-pool or lock dashboard;
- no EXPLAIN ANALYZE on remote/production;
- no 20/50/100 concurrent-client load;
- schema drift remains in the local DB, so full application integration is not a release gate until reconciled.
