# SYSTEM AUDIT A01 — Remediation Plan

This plan is for a later approved FIX phase. The current audit applied no fixes. Owners below are proposed responsibilities, not evidence that an agent or deployment owner has accepted the work.

## Release gates

The current verdict remains **NO-GO** until the P1 scheduler gap is resolved or an approved operational owner proves equivalent workers, the unit baseline is green, and the target DB/provider environment is classified. A GO decision also requires current negative authorization evidence and a staging performance plan; old local reports cannot substitute for those checks.

## Wave P0 — containment gate

No P0 exploit was confirmed. Keep payment provider live activation, owner Realtime enablement and production migration blocked until target verification. Do not run webhooks, seed/reset, migration up/down, load or payment transactions against the unclassified remote `.env.local` target. Preserve the three concurrent UI edits and do not reset the working tree.

Definition of done: written target classification (local/staging/production), redacted host/project evidence, approved service account/secret handling, and an explicit owner for each scheduled job.

## Wave P1 — payment, outbox and tenant safety

### P1.1 Install and verify durable workers

Owner: backend/deployment operator. Apply the migration-020 scheduler design only to the verified main database, or deploy an equivalent worker. Schedule `/api/internal/payments/reconcile` with its server-only secret at a bounded cadence. Keep jobs idempotent and batch-limited. Enable `realtime_delivery_config.owner_enabled` and `OWNER_REALTIME_ENABLED` only after private channel smoke tests.

Checkpoint: payment inbox retry age, pending intent age, pickup recovery count, outbox oldest pending, failed attempts and cron run logs are visible without payloads/tokens. Regression covers dropped response, duplicate webhook, late/mismatch event, retry, pickup issue/complete and outbox publish failure.

Risk: duplicate cron jobs, cron ACL, overlapping lease windows and provider retry storms. Use named job IDs, unique operation keys, bounded batch sizes and an operator rollback/disable procedure.

### P1.2 Verify data isolation on a clean local/staging target

Owner: backend/security. Run fixture-only negative tests for owner A/B stores, guest A/B orders, old/new table sessions, revoked/expired receipt, invalid PIN/GPS/remote QR, pickup before verified paid, duplicate/late webhook and private channel join. Inspect deployed RLS, grants, `SECURITY DEFINER` config, Storage bucket policy and Realtime policy from catalog views.

Checkpoint: cross-tenant reads/mutations return sanitized 401/403/404 as designed; no service-role key appears in browser chunks/logs; SQL function ACL matches migration intent. Do not label a hosted policy PASS from source alone.

Risk: testing wrong project or using real data. Guard by host/project/ref assertion, loopback/staging fixture IDs and a no-write catalog script.

## Wave P2 — performance and data growth

### P2.1 Measure before indexing

Owner: backend/database. On local/staging with representative synthetic shape, capture `EXPLAIN (FORMAT JSON)` for the 20 inventory rows, `pg_stat_statements` where permitted, p50/p95/p99, rows scanned, buffer hits, lock waits and index size. Do not use `EXPLAIN ANALYZE` or heavy queries on production.

Checkpoint: attach before/after plans and a data-shape note. A proposal is accepted only when it improves the target metric without unacceptable write amplification.

### P2.2 Apply conditional index/retention changes

Owner: backend/database; reviewer: deployment DBA. Evaluate the three index gaps and receipt audit retention from `SYSTEM_AUDIT_A01_SUPABASE_QUERY_REVIEW.md`: guest voice outbox scope/time, owner exception statuses, bill-version session-leading access, and audit `created_at` plus bounded cleanup. Use a reviewed forward migration; do not delete financial/receipt evidence.

Checkpoint: plan chooses the intended index, lock window is accepted, rollback/drop is documented, and staging concurrency remains correct. Verify queue order, settlement bill version, voice cursor dedupe and audit outcomes.

Risk: index creation locks, storage growth and stale partial predicates. Prefer concurrent index creation only in an approved non-transactional operation and monitor replication/vacuum.

### P2.3 Validate serverless/polling capacity

Owner: backend/performance. Measure service-role client creation, Supabase pool usage, request payload size, polling request/minute and Realtime reconnect bursts. Use 20/50/100 virtual clients only on approved local/staging fixtures, never production/payment accounts. Record duration, dataset shape, sample size, errors, p50/p95/p99 and timestamps.

Definition of done: capacity statement is scoped to the measured environment; no claim such as “supports 100 guests” is made without the run artifact.

## Wave P3 — quality, headers and observability

### P3.1 Restore contract/test green

Owner: Codex backend with UI owner review. Resolve A01-F006 by aligning `prepareOrderDraft`, `CreateOrderV1Input`, fixtures and the unit assertion around `variantId` presence/null semantics. Add cases for single-price and active variant pricing without accepting client price totals.

Checkpoint: unit, auth, integration and UI suites pass on the same commit; contract validator passes; no test uses a production bypass or fake payment authority.

### P3.2 Add reviewed web security headers

Owner: deployment/frontend security. Define CSP/HSTS/frame/referrer policy at the trusted edge or Next config. Start report-only, list the exact Supabase/payOS/image origins, then enforce after browser smoke tests. Keep API no-store and nosniff behavior.

Checkpoint: production-like header contract test, HTTPS/HSTS verification, no broken QR image/payment/realtime flows, CSP reports reviewed and secrets absent from reports.

### P3.3 Improve auth and operational telemetry

Owner: security/platform. Confirm Supabase Auth login limits, proxy/WAF limits and alerting before adding an app-level login bucket. Add metrics for unauthorized attempts, payment inbox age, rate buckets, outbox failures, receipt audit growth, provider mismatch and reconciliation lag. Keep correlation IDs and redacted logs.

Checkpoint: alerts have thresholds/runbooks; no token, PIN, pickup code, payment reference, account number or PII is logged.

## Dependencies and checkpoints

| Dependency | Required before | Evidence |
|---|---|---|
| Verified local/staging target | all DB/runtime work | redacted host/project/ref and fixture guard |
| Migration chain/catalog at target | RLS, EXPLAIN, scheduler | catalog version + read-only checks |
| Scheduler owner and secret | P1.1 | job IDs, cadence, health output |
| Representative fixture dataset | P2 | row counts/shape without PII |
| Provider test channel or signed fixture boundary | payment E2E | provider registration/signature evidence; no live money unless approved |
| Browser/audio environment | P3 UI/voice | device/browser matrix and logs |

## Definition of done for the audit follow-up

- P1 scheduler and target classification are proven, with retry/lease/cron health evidence.
- Cross-store, cross-session, expired/revoked, pickup-before-paid, duplicate webhook and private Realtime negative tests pass on a safe target.
- Query plans and benchmark artifacts cover all accepted index/retention changes.
- Unit/auth/integration/UI/typecheck/lint/build status is recorded for the exact commit.
- Headers, logs and reports remain redacted; no production data or secret is copied.
- Release verdict is updated only by a fresh audit of the resulting commit; this report remains historical evidence.
