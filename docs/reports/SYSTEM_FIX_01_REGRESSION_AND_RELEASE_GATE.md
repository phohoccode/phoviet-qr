# SYSTEM FIX 01 — Regression and Release Gate

## Exact current verification

Base source commit: `fb7a346e6ed4146c53091854bb15d14138b488e2`. Fix changes are uncommitted in the working tree. Environment: Windows, Node `v22.13.1`, npm `10.9.2`; dedicated local Supabase was started for fixture tests and then stopped; `.env.local` remote target remains unclassified.

| Command/check | Result | Evidence/limit |
|---|---|---|
| `npm run lint` | **PASS** | ESLint completed with `--max-warnings=0` |
| `npm run typecheck` | **PASS** | Next route type generation and `tsc --noEmit` completed |
| `npx vitest run --config tests/unit/vitest.config.mts` | **PASS — 27 files, 195 tests** | Includes stale `variantId` contract fix and Cron secret unit test |
| `npx vitest run --config tests/auth/vitest.config.mts` | **PASS — 9 files, 53 tests** | Auth validation/owner boundary unit suite |
| `npm run test:db` | **PASS — 2 files, 9 tests** | Dedicated local Auth/RLS/SSR transport fixture |
| Realtime publisher test | **PASS — 1 file, 6 tests** | Disposable local DB publisher migration/retry/idempotency checks |
| Payment HTTP smoke | **PASS** | Local synthetic fixture; 20 signed webhook ACKs → one ledger/ticket/credential; 20 completion replays → one audit/outbox; Cron GET auth covered |
| Targeted cart + Cron tests | **PASS — 2 files, 15 tests** | Included in full unit result; independently passed before full run |
| `npm audit --omit=dev --json` | **PASS — 0 production advisories** | Read-only package audit; no lockfile update |
| `node` parse `vercel.json` | **PASS — 2 cron entries** | Config syntax and expected paths checked |
| `npm run build` | **NOT_RUN** | Build could prerender/network against unclassified `.env.local` target |
| Full integration suite | **FAIL — 7 files failed, 18 passed; 22/181 tests failed** | Local DB has 27 migration history versions vs 21 workspace files; later DB-only versions/functions drift from current source |
| Browser acceptance | **NOT_RUN** | No browser/device claim |
| Supabase catalog/cron diagnostics | **PARTIAL — local read-only catalog** | Local identity, migration versions, RLS/policies, flags, functions and indexes inspected; pg_cron-specific queries skipped because the extension is absent; remote target not inspected |
| Payment provider/live webhook/load | **NOT_RUN** | Explicitly prohibited without approved fixture/provider environment |

## Regression matrix

| Area | Current evidence | Gate |
|---|---|---|
| Single-price cart draft | Unit PASS; canonical `variantId:null` asserted | PASS |
| Priced variant server selection/snapshot | Source and existing DB tests inspected; current DB test not run | BLOCKED |
| Inactive/mismatched/cross-store variants | Migration guards and existing integration cases present; not executed | BLOCKED |
| Cron secret missing/wrong/exact | Unit PASS; local payment HTTP smoke checks GET 401/200 | PASS local fixture |
| Manual reconcile POST secret | Local payment HTTP smoke checks missing-secret 401 and configured POST | PASS local fixture |
| Vercel reconcile GET | Route/config present; deployment not verified | BLOCKED |
| Payment inbox duplicate/late/mismatch | Local HTTP smoke covers 20 signed duplicate deliveries and one ledger/ticket; late/mismatch full suite not green | PARTIAL |
| Paid takeaway FIFO/pickup | Local HTTP smoke covers paid admission, pickup credential and 20 completion replays | PARTIAL |
| Dine-in FIFO/settlement/receipt | Existing source/tests; no DB fixture this turn | BLOCKED |
| Owner private Broadcast A/B | Existing SQL policy/source; no Realtime target | BLOCKED |
| Polling fallback/reconnect/voice dedupe | Existing controller/unit coverage; no browser target this turn | BLOCKED / historical local evidence only |
| Storage owner isolation | Local integration storage tests failed 2 cases against current DB/storage drift | FAIL / DRIFT |

The local catalog showed `pgcrypto` but no `pg_cron`, `owner_enabled=false`, zero order/outbox/payment-inbox rows after fixture cleanup, and DB-only migration versions `20261025000200`–`20261025000700`. The full integration failures are preserved as current schema/function drift evidence; no reset, migration or destructive cleanup was used.

## Open severity gates

- **P0:** none reproduced or statically confirmed.
- **P1:** scheduler/runtime ownership and target classification remain open. Code now supports a single Vercel Cron payment owner and a separately owned pg_cron Realtime publisher, but neither is installed/observed on the intended deployment.
- **P2 follow-up:** A01 F002 voice outbox index, F003 receipt audit retention, F004 owner exception index, F005 bill-version index and F007 CSP/HSTS remain intentionally excluded from this wave.

## Release decision

**Source fix:** **CONDITIONAL GO** for code review. Relevant lint, typecheck, unit, auth and package checks are green; no runtime DB/provider mutation was made.

**Staging/runtime:** **BLOCKED** until the operator reconciles the local/source migration set or points tests at a fresh DB from the reviewed tree, classifies the remote target, runs read-only diagnostics, proves exactly one payment scheduler, installs/reconciles named Realtime jobs, executes tenant/guest/private-channel negative tests and records health metrics.

**Production:** **NO-GO**. The repository does not prove production deployment, Vercel plan, cron invocation, DB migration state, RLS/ACL state, provider webhook registration or rollback ownership.

## Required next steps before GO

1. Verify Vercel plan. Hobby cannot run the per-minute cron; use Pro/Enterprise or one approved external scheduler.
2. Verify target host/project/ref and run `supabase/diagnostics/system_fix_01_ops_readonly.sql` with redacted output.
3. Confirm no existing payment scheduler owner, then deploy/configure `CRON_SECRET` and `PAYMENT_RECONCILE_SECRET`.
4. Apply/reconcile `supabase/operations/realtime_scheduler.sql` on the verified main DB; keep both Realtime flags false.
5. Run the tenant QA matrix with two fixture stores and browser/session capabilities, then run private Broadcast/reconnect/polling smoke tests.
6. Enable Realtime only after explicit operator approval; capture cron logs, outbox health, payment ages/errors and pickup recovery counts.
7. Re-run safe checks on the exact reviewed commit and update the verdict. Do not call production GO from static source or old local artifacts.

## Rollback gate

Disable the named Vercel/payment scheduler or external job, disable named Realtime jobs, set both Realtime flags false, and rotate the affected secret if necessary. Preserve payment/order/receipt/outbox evidence. Revert code through the normal reviewed commit path; use forward-only DB migration if a later schema change is required. No destructive reset, truncate, migration down or production stress test is authorized.
