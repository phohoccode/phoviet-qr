# SYSTEM AUDIT A01 — Supabase Query Review

Phạm vi là inventory tĩnh từ source/migrations. Không có DB target đã xác minh nên **không chạy EXPLAIN/ANALYZE, pg_stat_statements, advisor, query monitor hay load**. Các DDL bên dưới chỉ là đề xuất, **NOT EXECUTED**.

## Hot-path inventory

| # | API/function/source:line | Frequency/trigger | Tables, filter and order | Existing index/assessment | Status and conditional action |
|---:|---|---|---|---|---|
| 1 | `src/server/qr/service.ts:14-15` → `p2_execute(resolve)` | QR open, refresh, visibility | `qr_codes.public_code`, store/table/session/access | unique public code; session/access scope indexes | Likely bounded; verify plan and rate writes |
| 2 | `src/server/menu/service.ts:21-24` → `p2_menu_execute(public)` | menu load + conditional 304 | QR, stores, categories, items, options; store/active/order | category/item/option public indexes | 304 still authenticates in DB; measure p95 and payload |
| 3 | `src/app/api/public/table-sessions/verify/route.ts:7-25` → PIN RPC | PIN submit/retry | QR, tables, session, rate buckets, guest grants | QR/table/session/rate expiry indexes | Verify wrong-code rate buckets and lock contention |
| 4 | `src/server/orders/service.ts:9-10` → `p3_order_execute(create)` | customer submit/retry | QR/store/table/session/menu/options/variants; store + request key | `orders_session`, queue and menu indexes | Atomic lock order present; run concurrency test only in local/staging |
| 5 | `src/server/orders/service.ts:20-24` → `p3_order_execute(get)` | order tracking polling | order/session/access/items | order PK, session index; guest proof lookup | Verify no cross-session projection and rows scanned |
| 6 | `src/server/payments/service.ts:21-30` → `p4_checkout` | takeaway create | QR/store/menu/options/variants/orders/payment_intents/takeaway_requests | QR unique, payment unique, menu indexes | Measure store rate bucket and request-id advisory lock |
| 7 | `src/server/payments/service.ts:50-53` → `p4_payment_execute(get)` | payment/order polling | payment intent → order → takeaway request → browser context | payment intent PK/order unique; no live plan | Verify projection never leaks another browser scope |
| 8 | `src/server/payments/service.ts:55-84` → `prepare/attach` | after-response provisioning/retry | payment intent + store | pending index `(expires_at,id)` partial | Worker availability is P1 gap; measure lease conflicts |
| 9 | `src/app/api/webhooks/payments/[provider]/route.ts:9-16` → `p4_ingest/p4_process` | every signed webhook/replay | inbox, intent, order, payments, ticket counter | unique provider/event, provider transaction, retry/reference indexes | Verify duplicate/late/amount/account paths in staging |
| 10 | `src/server/payments/service.ts:100-118` → reconcile jobs | scheduled/manual once per minute | inbox received/failed + pending intents + pickup missing | retry/reference/pending indexes | No scheduler installed by repo; monitor batch age and failure count |
| 11 | `src/server/orders/owner-service.ts:23-42` → owner list | dashboard poll/filter/cursor | orders by store/status/service_date/ticket/created_at + counts/detail | queue/history partial indexes | Exception/pending counts lack matching status-leading index (F004) |
| 12 | `src/server/orders/owner-service.ts:44-55` → claim/ready/complete | owner mutation | store/order/session/operation_requests/outbox | store/order PK and partial queue | Lock order and strict FIFO require concurrency proof |
| 13 | `src/server/table-sessions/billing.ts:40-45` → `p5_session_execute(owner_bill)` | owner bill view | session/orders/items/settlement/snapshot | `orders_session(store_id,table_session_id,...)` | Measure nested JSON projection and outstanding count |
| 14 | `supabase/migrations/20261024001500_dinein_session_settlement.sql:117-122` → `p5_bill_version` | every bill/checkout | orders by `table_session_id,type`, nested order_items | composite starts with store_id, not constrained here | Index mismatch confirmed (F005); conditional index/filter fix |
| 15 | `src/server/table-sessions/billing.ts:57-64` → begin/cancel/confirm | owner settlement | store/session lock, all session orders, checkout snapshots, settlement | session unique + order session index | Verify lock wait/deadlock under two owner devices |
| 16 | `src/server/table-sessions/billing.ts:51-55` → receipt | receipt refresh/voice fallback | receipt_access by session/browser/token, receipt row, read audit | access scope index; audit only identity PK | Read audit grows without retention/index (F003) |
| 17 | `src/server/voice/event-feed.ts:218-228` → outbox recentRows | guest voice poll/cursor | outbox by aggregate/topic/created_at, exact count, limit 100 | pending/archive indexes do not match | Missing composite access path (F002); remove exact count or add partial index after EXPLAIN |
| 18 | `src/server/realtime/policy.ts:12-17` → owner auth | subscribe/reconnect/revalidate | delivery config singleton + `p2_rate` | singleton; rate bucket expiry | Verify per-principal rate and realtime config ACL |
| 19 | `supabase/migrations/20261024002000_private_realtime_outbox.sql:46-85` → publisher | pg_cron every second if installed | pending outbox, join by topic aggregate, insert realtime.messages | pending next_attempt index | Scheduler is manual; inspect queue age/failed attempts |
| 20 | `src/server/menu/storage.ts:63-74` → cleanup | daily cron/manual POST | image assets due/expired, Storage remove, cleanup state | `menu_image_cleanup_due` | Cron secret/config and orphan rate blocked |

## Index inventory observed

Useful existing indexes include QR public code/active uniqueness, session table/status, guest access scope/expiry, menu public projections, ticket/FIFO queue, owner queue/history, payment pending/inbox retry/reference, settlement unique success, receipt access scope, image cleanup due, realtime pending/archive, and menu variant item/default/name keys. There is no declared outbox `(aggregate_id, topic, created_at, id)` path, no receipt audit time index/retention job, no exception-status partial order index, and no table-session-leading bill-version index.

## Query-plan and measurement status

| Hotspot | Current plan | Proposed plan | Expected metric | Measurement gate |
|---|---|---|---|---|
| Guest voice | NOT MEASURED; exact count + filter/order on outbox | partial composite aggregate/topic/time index or bounded overflow query | p95 DB time, rows removed, CPU, count latency | local/staging data shape; no production ANALYZE |
| Owner exceptions/counts | NOT MEASURED; store/status counts | status-leading partial index | p95 list/count, buffer hits, write latency | staging EXPLAIN JSON + concurrency |
| Bill version | NOT MEASURED; table_session predicate on store-leading index | add session-leading index or add store predicate | p95 bill/settle, rows scanned | staging EXPLAIN and lock test |
| Receipt audit | NOT MEASURED; every read inserts | retention batch + optional created_at index | rows/day, table size, vacuum/insert p95 | approved retention window |
| Outbox publisher | NOT MEASURED; pending index exists | keep pending index; inspect join selectivity | oldest pending, publish p95, failed attempts | pg_cron local/staging only |

## SQL/index proposals — NOT EXECUTED

These are conditional examples, not migration instructions for production:

```sql
-- F002: validate topic set and selectivity first.
create index concurrently if not exists outbox_guest_voice_scope_time
  on public.outbox_events (aggregate_id, topic, created_at, id)
  where topic in ('order.accepted','order.ready','table_session.receipt_ready');

-- F004: exceptions view/counts only.
create index concurrently if not exists orders_owner_exceptions
  on public.orders (store_id, status, created_at desc, id desc)
  where status in ('pending_payment','payment_exception');

-- F005: only if the plan confirms the existing store-leading index is bypassed.
create index concurrently if not exists orders_session_bill_version
  on public.orders (table_session_id, type, id)
  where type = 'dine_in';

-- F003: use only with an approved retention design; index alone does not bound growth.
create index concurrently if not exists receipt_audit_created_at
  on public.session_receipt_read_audit (created_at, id);
```

For each proposal, record before/after `EXPLAIN (FORMAT JSON)`, rows scanned, buffer hits, p50/p95/p99, lock waits, insert/write latency, index size and rollback/drop procedure. `CREATE INDEX CONCURRENTLY` has transaction/locking operational constraints and must not be run in a migration transaction without review. Retention deletion must never touch `session_receipts`, payment evidence, orders or outbox archive.

## Other performance observations

- Service-role Supabase clients are created per server operation with `persistSession:false`, no-store fetch and timeouts. This preserves request isolation but may create several clients/RPC calls per HTTP request; pool/cold-start behavior is **NOT MEASURED**.
- Customer and owner snapshots use polling fallback with cursor/visibility/online guards. The source contains 5–12 second polling paths and coalescing controllers; no current aggregate request/minute or browser INP/LCP/CLS measurement was run.
- Realtime payloads are minimal invalidation envelopes, and business writers insert outbox rows in the same transaction. Delivery, cron installation and hosted channel policy are **BLOCKED**.
- Storage images are normalized to WebP with 1600px/5 MiB caps and long cache control. CDN hit ratio, upload latency and orphan cleanup are **NOT MEASURED**.
