# SYSTEM ACCEPTANCE A02 — Codex Final Report

Date: 2026-10-26 (Asia/Saigon)  
Source baseline before A02: `5798eeb572eb65d6032d1093fca304a5f62e1c8b`; final A02 report/trace commit: current HEAD after this report commit (`main`).  
Target class: dedicated local Supabase loopback fixture for permitted local tests; linked remote Supabase identity is **UNKNOWN** and was not contacted. Working tree contains concurrent evidence/test edits; they were preserved.

## Verdict and counts

**Production/staging: NO-GO.** The source checks are mostly green, but critical runtime gates are not proven: payment/Realtime scheduler installation, hosted target/RLS state, migration reconciliation, current browser acceptance, full integration, provider sandbox and production-like headers.

Evidence summary for this acceptance matrix: **PASS 12, FAIL 2, BLOCKED 4, NOT_RUN 5**. A status can be PASS for a bounded local/source claim while the corresponding production gate remains blocked.

## Finding closure matrix

| Finding | Current evidence | Status | Residual owner/risk |
|---|---|---|---|
| A01-F001 scheduler / workers | `vercel.json:3-6` and `supabase/operations/realtime_scheduler.sql:9-45` define ownership. Local catalog has no `pg_cron`; no job-run proof. | **BLOCKED / critical** | Operator must verify exactly one payment scheduler and named Realtime jobs. |
| A01-F002 Voice feed hot path | `src/server/voice/event-feed.ts:207-228`; FIX02 artifact records 20-iteration synthetic p95 51.226→0.390 ms. Index migration `20261025000800` is not in local catalog. | **PASS source / BLOCKED deployment** | Apply only on reconciled approved target and remeasure. |
| A01-F003 receipt audit retention | `20261024001600_closed_session_receipts.sql:46-60,209-229` records audit rows; no approved retention job/policy exists. | **BLOCKED** | Owner must approve retention and bounded cleanup design. |
| A01-F004 owner exceptions | FIX02 artifact records synthetic p95 18.265→0.099 ms; source index is in `20261025000800`. | **PASS source / BLOCKED deployment** | Verify migration state and write/lock overhead on representative staging. |
| A01-F005 bill-version access path | FIX02 artifact explicitly says NOT_MEASURED; no current migration closes it. | **NOT_RUN** | Measure on representative dine-in fixture before index decision. |
| A01-F006 variant contract | `src/lib/validations/orders.ts:14`, cart/variant tests and unit suite 198/198 pass; server migration validates active scoped variant and snapshots price. | **PASS source/unit** | Full current DB variant matrix is blocked by schema drift. |
| A01-F007 headers/CSP | `src/config/security-headers.ts:15-61`, `next.config.ts:6`; header contract tests pass. Hosted/browser response not measured. | **PASS source / BLOCKED runtime** | Run Report-Only browser matrix, then obtain approval before enforce/HSTS. |
| A01-S001 login brute force | Auth unit 53/53; Supabase Auth/WAF settings and negative hosted tests unavailable. | **BLOCKED / unverified** | Provider/WAF owner must supply read-only policy proof. |
| A01-B001 target/deployed state | Local loopback identity/read-only catalog verified; linked remote remains unclassified. | **BLOCKED / critical** | Classify deployment/project and reconcile migrations. |
| OPS / Ops Mode | `supabase/migrations/20261025000200_ops_mode_i01.sql` is absent from source; related functions appear only in drifted local catalog. | **BLOCKED** | Reconcile the reviewed migration set before acceptance. |
| Realtime | Publisher unit/local 6/6 PASS; historical private broadcast artifact PASS, but latest browser artifact is FAIL at guest PIN UI and local `pg_cron` is absent. | **FAIL current browser / BLOCKED deployed** | Fix/re-run browser flow and prove DB commit→outbox→private frame. |
| VOICE | Unit/source guards pass; no current browser/audio deployment proof. | **BLOCKED** | Gemini/browser/device acceptance required. |

## Tests run on or against this source

- `npm run lint` — PASS.
- `npm run typecheck` — PASS.
- `npx vitest run --config tests/unit/vitest.config.mts` — 28 files / 198 PASS.
- `npm run test:auth` — 9 files / 53 PASS.
- `npx vitest run --config tests/ui/vitest.config.mts` — 36 files / 376 PASS.
- `npm run test:db` — 2 files / 9 PASS on the loopback fixture.
- `npx vitest run --config tests/integration/vitest.config.mts tests/integration/realtime/publisher.test.ts` — 1 file / 6 PASS.
- `node tests/integration/payments/http-smoke.mjs` — PASS after the A02 log-order compatibility patch; local synthetic fixtures only, no provider network.
- `npm audit --omit=dev --json` — 0 advisories.
- `npx vitest run --config tests/integration/vitest.config.mts` — FAIL/aborted after observed failures in Realtime HTTP, billing, orders, owner queue, table-pin, storage and phase2; current local DB has 27 catalog migrations vs 22 source files.
- Browser acceptance evidence `docs/reports/evidence/REALTIME_QA01_BROWSER.json` — latest recorded result FAIL at guest UI PIN timeout; no hosted proof.
- Build, hosted headers, provider sandbox/live, 20→50→100 current load, and production deployment — NOT_RUN/BLOCKED.

## A02 source change

The only runtime source adjustment made during this acceptance was `src/server/security/trace.ts`: preserve `event` and `correlationId` as the first JSON fields so the existing HTTP smoke log parser remains compatible, while retaining the sanitized structured fields. It is included in the final report commit. No business, payment, FIFO, receipt, RLS, migration or UI contract was changed.

## Dependency map

FIX 01 scheduler/deployment and Realtime enablement are operator-owned. FIX 02 migration 00800, F003 retention and F005 measurement require migration-state reconciliation. FIX 03 headers are source-ready but Report-Only. Gemini owns browser/UI acceptance; the latest browser artifact is not PASS. These dependencies prevent a production GO.
