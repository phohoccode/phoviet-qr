# SYSTEM ACCEPTANCE A02 — Production GO / NO-GO

## Decision

**NO-GO.** This decision is based on current evidence, not on the existence of code or historical reports.

## Blocking list

| Severity | Blocker | Owner | Evidence / release action |
|---|---|---|---|
| P1 | Target/deployed DB and migration state unknown; local catalog 27 vs source 22 | Operator / Supabase owner | Classify host/project, reconcile migrations or create fresh reviewed fixture; rerun DB matrix. |
| P1 | Payment scheduler and Realtime pg_cron jobs not proven; local pg_cron absent | Deployment operator | Prove exactly one payment owner, named job rows/run logs, secrets and bounded health. |
| P1 | Current browser acceptance FAIL at guest PIN UI; latest artifact is not PASS | Gemini/UI owner + Codex runtime owner | Reproduce on clean local/staging, fix root cause only with regression, rerun owner/guest/Realtime/polling/receipt flows. |
| P1 | Full integration has current failures across billing/orders/queue/storage/phase2/Realtime | Codex + DB owner | Reconcile migration/function drift; do not reset remote or hide failures. |
| P1 | Hosted RLS/Storage/Auth/WAF/provider controls unverified | Operator/provider owner | Run read-only catalog and approved negative/provider sandbox matrix. |
| P2 | F003 retention policy and bounded cleanup absent | Product/data owner | Approve retention separately from financial/receipt evidence, dry-run and test. |
| P2 | F005 bill-version measurement absent | Codex/DB owner | Measure representative path before DDL. |
| P2 | CSP/HSTS/production-like response and violation evidence absent | Deployment + UI owner | Run Report-Only header/browser matrix; approval before enforce/HSTS. |
| P2 | Current 20→50→100 load/telemetry and Voice device acceptance absent | QA/ops owner | Run bounded synthetic load and browser/audio matrix. |

## Release checklist after blockers clear

1. Freeze an exact commit and migration checksum; verify Node/npm and lockfile.
2. Confirm one payment scheduler owner and three named Realtime jobs, recent successful runs, bounded batches and alert owner.
3. Run two-store owner/guest negative matrix, receipt TTL/revocation, Storage ACL, private channel/JWT expiry and cross-origin mutation tests.
4. Run signed provider sandbox fixtures for invalid/duplicate/late callbacks, idempotency, FIFO and pickup; no live money.
5. Run header snapshots on success/validation/redirect/401/403/404/500 and Chromium desktop/mobile Report-Only flows. Keep CSP enforce/HSTS off until approved.
6. Run reconciled DB integration, current load, Realtime frame and Voice tests. Compare p95/p99 and error budgets to approved SLOs.
7. Prepare canary with `OWNER_REALTIME_ENABLED=false`, DB owner flag false, CSP Report-Only and HSTS false. Record rollback owner and monitoring links.

## Rollback / disable plan

Disable the named payment/Realtime schedulers or feature flags through the verified control plane; preserve all order/payment/outbox/receipt evidence. Redeploy with CSP enforce/HSTS disabled, keep polling fallback, and revert code through the reviewed commit path. Stop immediately on payment mismatch, duplicate ticket, tenant leak, secret log, cross-store event, unexplained migration drift or missing scheduler heartbeat.

## Operator decision required

The project owner must provide the classified staging/production target, approve any migration/index/retention operation, identify the single scheduler owner, supply Auth/WAF/provider read-only evidence, and nominate rollback/alert owners. Until then, `READY_FOR_FINAL_QA: NO_GO` and production deployment is not authorized.
