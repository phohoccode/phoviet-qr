# SYSTEM FIX 02 — SQL Migration and Rollback Plan

## Current migration artifact

[`20261025000800_query_hotpath_indexes.sql`](E:/Project/QR-Ordering-PV/supabase/migrations/20261025000800_query_hotpath_indexes.sql) contains two forward indexes:

1. `outbox_guest_voice_scope_time` on `(aggregate_id, created_at, id)` with the current guest Voice topic predicate.
2. `orders_owner_exceptions_order` on `(store_id, created_at DESC, id DESC)` for `pending_payment` and `payment_exception`.

The file is transactional with `lock_timeout='3s'`; it does not use `CREATE INDEX CONCURRENTLY`. It was **not applied** through Supabase migration tooling because the local DB contains seven migration versions absent from the workspace and the remote target is unclassified.

## Why these definitions

F002 measurements showed that the exact-count path still used a sequential scan even after the index; the source fix removes exact count and uses the index for a bounded sentinel page. The index predicate is limited to the allowlisted guest Voice topics.

F004 measurements showed the status-leading candidate was not selected for the newest-page sort. The order-leading partial index follows the actual `ORDER BY created_at DESC, id DESC` and produced a bounded index scan.

F005 has no migration in this wave. F003 has no retention DDL because policy and operator approval are missing.

## Target gate before applying

The operator must verify, read-only:

- exact project ref/host and local/staging/production classification;
- migration history reconciled with repository files;
- existing index definitions via `pg_indexes` and `pg_stat_user_indexes`;
- write volume/maintenance window and lock policy;
- current F002/F004 plans on representative synthetic/staging shape;
- no competing migration or agent editing the same sequence.

Do not apply to production solely because the SQL parses. Remote target and migration drift are current blockers.

## Production-safe execution options

Option A: run the transactional migration during an approved low-write window with the 3-second lock timeout. If lock acquisition fails, the transaction aborts without partial index creation.

Option B: for a deployment that requires non-blocking index creation, create each index with a separately reviewed `CREATE INDEX CONCURRENTLY` operation outside a transaction block, monitor progress/locks, then record the resulting definition. Do not copy `CONCURRENTLY` into this migration file.

After either option, verify:

```sql
select indexname,indexdef
from pg_indexes
where schemaname='public'
  and indexname in ('outbox_guest_voice_scope_time','orders_owner_exceptions_order');
```

Then run `EXPLAIN (FORMAT JSON)` for the exact current SQL and record the plan, rows scanned, buffer hits, p50/p95/p99, write latency and index size.

## Rollback

Rollback is a reviewed forward operational action, not migration-down:

```sql
drop index concurrently if exists public.outbox_guest_voice_scope_time;
drop index concurrently if exists public.orders_owner_exceptions_order;
```

Execute those statements only outside a transaction block and only after confirming the index is owned by this change. If the deployment used transactional creation, a failed transaction leaves no index. Never drop unrelated indexes by pattern, and never delete orders, outbox, payment or receipt rows as a rollback.

## F003 retention plan — deferred

Before any retention implementation, document approved retention duration, legal/incident requirements, batch size, stop switch, monitoring and restore strategy for `session_receipt_read_audit`. Test a dry-run count on local/staging, then use bounded batches and a time index only if the plan proves it is needed. No cron/cleanup is enabled by this fix.

## F005 plan — deferred

Build a fresh/reconciled local DB with representative dine-in sessions/orders/items. Compare the existing `p5_bill_version` query against either a server-side store predicate or a session-leading partial index. Confirm bill version, settlement amount, lock waits and receipt immutability before creating any DDL.
