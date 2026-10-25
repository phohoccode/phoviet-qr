# SYSTEM FIX 01 — Codex Implementation Report

Date: 2026-10-25 (Asia/Saigon)  
Mode: IMPLEMENT + VERIFY + REPORT. The A01 reports remain unchanged historical evidence.

## Result

The source-side fix is ready for a classified Vercel deployment, but no remote database, cron job, Realtime flag or payment provider was changed. The dedicated local stack was started for safe verification and then stopped. Production remains **NO-GO** until the target and Vercel plan are verified and the safe runtime smoke matrix passes.

Base HEAD at the start of this fix: `fb7a346e6ed4146c53091854bb15d14138b488e2` (`main`, 2026-10-25 23:18:05 +0700). The fix is currently uncommitted. No parallel UI files were overwritten.

## Changed files and behavior

| File | Before | After | Evidence |
|---|---|---|---|
| `src/app/api/internal/payments/reconcile/route.ts` | Only manual authenticated `POST` | Adds force-dynamic, 60-second bounded `GET` for Vercel Cron; manual POST remains separate | `GET` verifies `CRON_SECRET`; `POST` verifies `PAYMENT_RECONCILE_SECRET` |
| `src/server/payments/service.ts` | Reconcile returned retry/check/pickup counts and swallowed per-job failures | Adds a separate constant-time Cron secret verifier and `failedEvents`/`failedIntents` counters; durable DB/provider state remains authoritative | No payment state is invented by UI or the worker |
| `vercel.json` | Only daily image cleanup cron | Adds `/api/internal/payments/reconcile` every minute UTC | Requires Vercel Pro/Enterprise or an approved external scheduler; Hobby cannot deploy a per-minute cron |
| `.env.example` | `CRON_SECRET` described for image cleanup | Documents shared server-only Vercel Cron bearer secret and rotation boundary | No secret value added |
| `supabase/operations/realtime_scheduler.sql` | Named pg_cron jobs plus activation | Adds fail-closed post-install validation for exactly one active job per owned name and expected publisher/archive schedule | Not executed |
| `supabase/diagnostics/system_fix_01_ops_readonly.sql` | No FIX-01 diagnostic artifact | Adds read-only target, extension, cron, run-log, flag, ACL/RLS, outbox and payment health queries | Not executed |
| `tests/unit/cart/domain.test.ts` | Expected a single-price draft without `variantId` | Requires canonical `variantId: null` | Unit suite now passes |
| `tests/unit/reconcile-secret.test.ts` | No Cron bearer unit test | Tests exact/missing/wrong `CRON_SECRET` | 1/1 pass |
| `tests/integration/payments/http-smoke.mjs` | Tested manual POST auth only | Adds GET Cron auth negative/positive coverage for local HTTP smoke | Local synthetic smoke PASS; historical evidence files restored |

## F001 mapping: payment and Realtime workers

Payment reconciliation now has one application scheduler owner: Vercel Cron invokes the GET route. Vercel supplies the configured `CRON_SECRET` as a Bearer Authorization header; the route rejects missing, short or wrong values before any DB/provider work. Manual operators retain the POST route with a distinct `PAYMENT_RECONCILE_SECRET`. No credential is placed in a URL, query string, SQL file, client bundle or response.

The worker is bounded by the existing database batch sizes (up to 100 inbox events and 10 pending intents per run), the existing DB RPC lock/lease/idempotency design and a 60-second route duration cap. Repeated runs remain safe: `p4_process` deduplicates inbox/transaction evidence, payment preparation uses a lease, and pickup issue/complete uses DB uniqueness and locks. The response now exposes only counts: checked, retried, failed event/intents and pickup checked/issued.

Realtime remains a separate responsibility owned by Supabase pg_cron: `qr-realtime-publish` every second, `qr-realtime-archive` every minute and bounded run-log cleanup. The updated operations script refuses to complete if any owned job is missing, duplicated, inactive or has an unexpected publisher/archive schedule. It does not delete unknown jobs. `owner_enabled` and `OWNER_REALTIME_ENABLED` remain disabled until authenticated private-channel smoke tests pass.

The publisher SQL already performs post-commit outbox publication, `FOR UPDATE SKIP LOCKED`, bounded exponential retry, `published_at`/`skipped_at` tracking, minimal ID/version/type envelopes and archive retention (`supabase/migrations/20261024002000_private_realtime_outbox.sql:38-114`). The fix adds the operator guard and diagnostics; it does not claim that pg_cron is installed or running.

## B001 target gate

The CLI local profile exposes loopback API/DB endpoints and was positively classified as the dedicated `qr-ordering-p1c02-local` fixture while it was running. The application `.env.local` still points to a separate remote Supabase URL and the CLI has a linked project ref ending in `…gtnk`; that remote environment is not classified as local, staging or production. Secret values, DB URLs and headers were not printed.

The local target was inspected read-only. It has `pgcrypto` but no `pg_cron`, `realtime_delivery_config.owner_enabled=false`, zero orders/outbox/payment-inbox rows after fixture cleanup, and 27 migration history versions. The workspace contains 21 migration files; versions `20261025000200` through `20261025000700` are recorded in the local DB but absent from the current tree. The DB also contains later `ops_mode_snapshot_*`, `p4_owner_confirm_takeaway`, `p5_personal_bill` and `p6_location_verdict` functions that are absent from the current source/migration tree. This schema drift explains why the full integration suite cannot be treated as a current source/DB acceptance. No migration, cron installation, seed/reset, remote webhook, payment transaction or Realtime flag change was run.

## F006 mapping: variant contract

The server contract remains authoritative: `src/lib/validations/orders.ts:8-20` accepts `variantId` as a nullable canonical identifier; `src/features/cart/domain.ts:90-95` emits it; migration `20261025000100_menu_variants.sql:273-292,353-372` resolves the variant and snapshots server-side base/add-on prices. The stale unit assertion was aligned to require `variantId: null` for the existing single-price fixture. Existing integration coverage contains priced variant, add-on, inactive and cross-scope server cases, but those DB tests were not run in this turn.

## Verification performed

- `npm run test:db`: **2 files, 9 tests PASS** on the dedicated loopback DB; owner Auth/RLS cross-store checks passed.
- `npx vitest run --config tests/integration/vitest.config.mts tests/integration/realtime/publisher.test.ts`: **1 file, 6 tests PASS** on a local disposable DB; publisher migration/idempotency checks passed.
- `node tests/integration/payments/http-smoke.mjs`: **PASS** on local synthetic fixtures. It covered scoped 401/404, CSRF, pending/ready gates, 20 signed webhook ACKs producing one ledger/ticket/credential, 20 completion replays producing one audit/outbox, and the new Cron GET auth.
- `npx vitest run --config tests/unit/vitest.config.mts`: **27 files, 195 tests PASS**.
- `npx vitest run --config tests/auth/vitest.config.mts`: **9 files, 53 tests PASS**.
- `npm run lint`: **PASS**.
- `npm run typecheck`: **PASS** (`next typegen` and `tsc --noEmit`).
- `npm audit --omit=dev --json`: **PASS**, 0 production advisories.
- `node` parsed `vercel.json` and confirmed two cron entries.
- Secret-pattern scan of the new reports/artifacts: no credential-shaped output.
- `git diff --check`: **PASS** after restoring generated historical evidence files.

`npx vitest run --config tests/integration/vitest.config.mts`: **FAIL — 7 files failed, 18 passed; 22/181 tests failed**. Failures span orders, billing, owner queue, storage, phase2 and Realtime HTTP snapshot. The local DB migration history/function catalog is ahead of the current workspace, so these are recorded as schema-drift/current-contract blockers, not silently patched by reset/migration.

Not run: `npm run build`, full browser acceptance, Supabase pg_cron installation, provider calls, load tests and Realtime enablement. The target gate prevents safe claims for those items.

## Remaining risks and follow-up

1. Vercel plan and production deployment state are unknown. Vercel Hobby permits only daily cron schedules; the per-minute reconciliation entry requires Pro/Enterprise or an approved external scheduler. See the runbook.
2. The Vercel Cron entry is code/config only until a production deployment registers it and its logs show successful invocations. Vercel Cron invokes production deployments only and does not prove DB worker health.
3. Realtime pg_cron jobs are still not installed or observed. The operations script and diagnostics are ready for a verified main database.
4. The current local DB has migration/function drift relative to the workspace. Reconcile the missing migration artifacts or point tests at a fresh DB created from the reviewed tree before using the full integration suite as release evidence.
5. A01 F002/F003/F004/F005/F007 remain follow-up items by explicit scope: no index/retention/header/performance change was silently included.
6. Full tenant negative matrix, Storage policy checks, deployed RLS/ACL checks, and provider sandbox/live webhook checks remain BLOCKED or partial despite the focused local passes.

## Release status

**Source readiness:** CONDITIONAL GO for review of this narrow fix, with the listed tests green.  
**Runtime/staging readiness:** BLOCKED until target classification, scheduler plan verification, DB diagnostics and negative security tests.  
**Production release:** **NO-GO**.
