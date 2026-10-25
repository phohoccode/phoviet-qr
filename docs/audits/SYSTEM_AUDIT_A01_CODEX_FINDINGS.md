# SYSTEM AUDIT A01 — Findings

Status vocabulary: **CONFIRMED** means the repository evidence is directly reproducible by inspection or the recorded safe baseline; **SUSPECTED** means a risk needs runtime/provider evidence; **BLOCKED** means the required target or permission was unavailable. No finding authorizes a production fix during this audit.

## Confirmed findings

### A01-F001 — P1 — Payment/realtime worker scheduling is not installed by the repository

- **Category:** availability, payment consistency, realtime operations.
- **Location:** `vercel.json:2-4`; `supabase/operations/realtime_scheduler.sql:1-10`; `docs/handoffs/P4_C01_CODEX_PAYMENT_HANDOFF.md:22-29`.
- **Affected roles/tenants:** all stores; takeaway buyers waiting for provider reconciliation/pickup; owners relying on private Broadcast.
- **Trigger/precondition:** deploy the app without separately applying pg_cron and scheduling authenticated `POST /api/internal/payments/reconcile`.
- **Observed evidence:** Vercel declares only the menu image cleanup cron. The SQL scheduler is explicitly a main-database manual operation. The payment handoff states that no scheduler is installed automatically. Realtime config defaults `owner_enabled=false` in `supabase/migrations/20261024002000_private_realtime_outbox.sql:13-21`.
- **Impact:** uncertain payment intents, webhook inbox retries, pickup credential recovery and outbox publications can remain pending indefinitely; owner realtime falls back or stays disabled. A payment may be valid but not admitted to FIFO in the expected window.
- **Reproducibility:** inspect the three files; no deployment-side scheduler resource is present. Live execution was not attempted.
- **Minimal proposed fix:** after target verification, install one trusted reconcile schedule and the migration-020 pg_cron publisher/archive jobs; set delivery enablement only after private-channel smoke tests. Keep an authenticated GET/poll fallback.
- **Regression tests:** local/staging canary with dropped response, duplicate signed webhook, failed inbox process, pickup recovery, outbox retry/skip and cron run-log health; verify ticket is assigned once and no event is lost.
- **Risk of fix:** scheduler duplication, overlapping leases, cron permissions and rate limits; use named jobs, bounded batches and observe `realtime_delivery_health()` before enabling.
- **Status:** **CONFIRMED** repository/deployment gap.

### A01-F002 — P2 — Guest Voice feed performs exact-count outbox reads without a matching access path

- **Category:** database performance / voice polling.
- **Location:** `src/server/voice/event-feed.ts:207-228`; existing outbox indexes in `supabase/migrations/20261024002000_private_realtime_outbox.sql:23-29`.
- **Affected roles/tenants:** guest takeaway and dine-in scopes; load increases with outbox history and concurrent polling.
- **Trigger/precondition:** `GET /api/public/voice/events` with Smart Voice enabled and repeated cursor polling.
- **Observed evidence:** query filters `aggregate_id`, `topic`, `created_at`, orders by `created_at,id`, limits 100, and requests `{ count: "exact" }`. Existing indexes cover `next_attempt_at` and archive readiness, not this predicate/order.
- **Impact:** exact-count and sort can scan/filter a growing outbox table on every authorized voice poll; p95 latency and DB CPU can rise under 20/50/100 guests. No exploit or measured latency was claimed.
- **Reproducibility:** source/index catalog inspection; `EXPLAIN` not run because DB target is unverified.
- **Minimal proposed fix:** conditionally add a partial composite index such as `outbox_events(aggregate_id, topic, created_at, id)` for the guest event topics, or remove exact count in favor of bounded overflow detection after measuring.
- **Regression tests:** staging `EXPLAIN (FORMAT JSON)`, rows removed/returned, p95 at representative outbox cardinality, cursor dedupe and authorization negative cases.
- **Risk of fix:** index write amplification and partial predicate drift when new guest topics are added; verify storage and insert latency before rollout.
- **Status:** **CONFIRMED** query/index gap; latency impact unmeasured.

### A01-F003 — P2 — Receipt read audit has no retention/index path

- **Category:** data growth / abuse resistance / performance.
- **Location:** `supabase/migrations/20261024001600_closed_session_receipts.sql:46-60,209-230`.
- **Affected roles/tenants:** every guest/owner receipt read; all stores share the table.
- **Trigger/precondition:** repeated receipt reads, denied UUID guesses or voice fallback reads.
- **Observed evidence:** every denied/allowed/expired/not-ready read inserts into `session_receipt_read_audit`; only the identity primary key is created. No cleanup function/job or `created_at` index exists in the repository.
- **Impact:** unbounded table growth and write amplification can increase storage and vacuum cost; forensic queries by time are slower. `browser_hash` is a capability hash, not plaintext, but retention is still undefined.
- **Reproducibility:** static migration and call-site inspection; no live row growth measured.
- **Minimal proposed fix:** define a documented retention policy, add `created_at` index only if retention deletion/query needs it, and run bounded service-role cleanup outside customer request paths.
- **Regression tests:** retention boundary, bounded batch deletion, audit insert success under denied access, no deletion of receipt/order evidence.
- **Risk of fix:** deleting audit evidence too aggressively; separate audit retention from receipt/payment retention and obtain operator approval.
- **Status:** **CONFIRMED** missing retention/index implementation.

### A01-F004 — P2 — Owner exceptions/counts lack a status-leading access path

- **Category:** owner dashboard performance.
- **Location:** `supabase/migrations/20261023000800_owner_order_queue.sql:13-16`; `supabase/migrations/20261024001200_payment_review_queue.sql` owner queue replacement; `supabase/migrations/20261023000800_owner_order_queue.sql:45-78`.
- **Affected roles/tenants:** owners viewing `exceptions` and queue counts; large stores with payment holds.
- **Trigger/precondition:** owner list polling with `view=exceptions` or any list response that computes counts.
- **Observed evidence:** candidate/count queries filter `store_id` and status. Existing partial indexes cover accepted/preparing/ready and completed/cancelled, but not `pending_payment`/`payment_exception`; counts scan all store orders.
- **Impact:** exception list/count latency grows with historical order volume and can compete with FIFO writes. No current plan or p95 was measured.
- **Reproducibility:** compare source predicates to index catalog; live `EXPLAIN` blocked.
- **Minimal proposed fix:** conditionally add a partial index for exception statuses, e.g. `(store_id, status, created_at desc, id desc) WHERE status IN ('pending_payment','payment_exception')`, after plan review.
- **Regression tests:** queue order/FIFO correctness, count consistency, plan uses index, write overhead and lock timing.
- **Risk of fix:** extra index maintenance and migration lock; use `CREATE INDEX CONCURRENTLY` only in approved environment and define rollback/drop procedure.
- **Status:** **CONFIRMED** index coverage gap; impact unmeasured.

### A01-F005 — P2 — Bill-version query does not constrain the leading column of its composite index

- **Category:** settlement/billing performance.
- **Location:** `supabase/migrations/20261024001500_dinein_session_settlement.sql:117-122`; existing `orders_session` index `supabase/migrations/20261023000700_dine_in_orders_fifo.sql:33-34`.
- **Affected roles/tenants:** owner settlement and guest bill reads for dine-in sessions.
- **Trigger/precondition:** `p5_bill_version(sid)` called during bill reads, checkout and settlement.
- **Observed evidence:** `p5_bill_version` filters `orders.table_session_id=sid` and `type='dine_in'`; the available `orders_session` index begins with `store_id`, which this function does not constrain. The UUID session key is globally unique, but no table-session-leading index is declared.
- **Impact:** planner may scan a large orders relation for each bill-version calculation; settlement latency and DB CPU can increase as order history grows.
- **Reproducibility:** source/index comparison; no EXPLAIN due blocked target.
- **Minimal proposed fix:** either pass/store scope and add `store_id` predicate, or conditionally add `(table_session_id, type, id)` after measuring.
- **Regression tests:** bill-version equality, concurrent checkout/settlement, plan and p95 at realistic order counts.
- **Risk of fix:** redundant index/write cost; choose one path based on actual plan and selectivity.
- **Status:** **CONFIRMED** query/index mismatch; plan impact unmeasured.

### A01-F006 — P2 — Current unit contract is red after menu-variant implementation

- **Category:** clean code / contract regression.
- **Location:** `src/features/cart/domain.ts:90-95`; `src/lib/validations/orders.ts:8-20`; `tests/unit/cart/domain.test.ts:102-105`.
- **Affected roles/tenants:** all customer carts; CI/release pipeline.
- **Trigger/precondition:** run `npx vitest run --config tests/unit/vitest.config.mts` after variant support is present.
- **Observed evidence:** `prepareOrderDraft` emits `variantId` on each item (including the default `null`); the strict server schema accepts it. The unit test still expects item keys only `menuItemId,note,optionIds,quantity`. Baseline result: 25 files, 193 passed and 1 failed test.
- **Impact:** release checks fail; stale client contract can hide variant regressions or cause downstream consumers to disagree about field presence.
- **Reproducibility:** exact command above, failure at test line 104.
- **Minimal proposed fix:** update the test/contract to require the canonical `variantId` field, and add separate single-price/variant cases; do not silently strip the field from the server contract.
- **Regression tests:** cart draft serialization, single-price null variant, active/inactive variant selection, server Zod acceptance and snapshot pricing.
- **Risk of fix:** changing shared fixture expectations can mask an unintended API change; review contract and UI consumers together.
- **Status:** **CONFIRMED**.

### A01-F007 — P2 — No repository-level CSP/HSTS/security-header policy

- **Category:** web security defense-in-depth.
- **Location:** `next.config.ts:3-15`; repository has no `middleware.*`/`proxy.*`; API helper sets only `Cache-Control`, `Pragma`, `Referrer-Policy`, `X-Content-Type-Options` in `src/server/security/api.ts:72-77`.
- **Affected roles/tenants:** owner and guest browsers, especially production HTTPS deployments.
- **Trigger/precondition:** deploy behind a proxy that does not inject CSP/HSTS/frame/referrer policy consistently, or introduce a future XSS sink.
- **Observed evidence:** Next config only defines image remote patterns; no global `headers()` policy, middleware, or equivalent is present. No direct XSS sink was found by the static scan.
- **Impact:** missing defense-in-depth against script injection, downgrade and framing; severity is lower while React escaping and URL validation remain intact.
- **Reproducibility:** inspect config and absence of middleware; hosted proxy headers were not inspected.
- **Minimal proposed fix:** define reviewed CSP/HSTS/frame/content-type policy at the trusted deployment boundary or Next config, with report-only rollout and explicit Supabase/payOS/image origins.
- **Regression tests:** header contract test in production-like server, CSP report-only canary, HTTPS redirect/HSTS verification, image/payment/realtime origin allowlist.
- **Risk of fix:** breaking inline assets, Supabase Realtime or provider redirects; stage and monitor before enforcement.
- **Status:** **CONFIRMED** repository gap; deployment-proxy coverage unverified.

## Suspected / unverified

### A01-S001 — P3 — Login brute-force protection is not visible at application layer

- **Category:** auth abuse resistance.
- **Location:** `src/features/owner/auth-actions.ts:17-45`; `src/server/auth/login-validation.ts:3-21`.
- **Evidence:** action validates input and delegates to Supabase Auth, but no local rate key or lockout is present. Supabase Auth provider quotas/config were not inspected.
- **Impact:** depends on hosted Auth controls; cannot claim an exploitable gap without provider settings and traffic limits.
- **Proposed verification:** confirm Auth rate limits, reverse-proxy WAF and alerting in staging; add app-level bounded rate limit only if provider policy is insufficient.
- **Status:** **SUSPECTED / UNVERIFIED**.

## Blocked findings / runtime assertions

### A01-B001 — P1/P2 classification blocked — Hosted DB/RLS/provider state cannot be asserted

- **Category:** coverage boundary.
- **Evidence:** `supabase status` showed local services stopped and a remote linked configuration; `.env.local` contains server/payment values but target environment was not verified. No `DATABASE_URL` is present. Integration/DB/browser suites were therefore not run.
- **Missing evidence:** deployed migration versions, RLS policies/grants, function ACL/security-definer state, Storage bucket policies, Realtime settings, pg_cron jobs, provider webhook registration, row counts, query plans, locks, pool limits and actual cookie/proxy headers.
- **Safe next step:** verify host/project ref/DATABASE_URL with secrets redacted, classify local/staging, use fixture data and read-only catalog/EXPLAIN, then run negative tests. Do not run against an unclassified target.
- **Status:** **BLOCKED**.
