# B02 release gate

## Current verdict: PASS local backend; BLOCKED production rollout

Final local verification passed: focused B02/H01/migration 21/21, selected backend regression 82/82, auth 69/69, unit 244/244, route generation, TypeScript, lint and production build. Counts overlap. Historical H01 cleanup and final source checks are no longer blockers. See [QA matrix](CASH_BACKEND_B02_QA_MATRIX.md) for exact evidence.

Remaining rollout gates: Gemini must integrate the B02 contract and remove the retired creator UI; B02 browser acceptance, staging schema/Auth/RLS/realtime checks and real provider cancellation/late-webhook behavior remain unmeasured. Existing H01 reports also record six baseline UI failures; this task does not claim a green repository-wide UI gate. No push, merge, deployment or hosted migration was performed.

## Release sequence

1. Review the exact migration and drift preflight against the deployed H01 function hashes. If H01 is absent or definitions differ, prepare a reviewed forward compatibility plan; do not remove the drift guard.
2. Apply `20261030000200_existing_takeaway_cash_b02.sql` to staging, never directly to production from this workspace.
3. Deploy server endpoints/service, integrate Gemini UI using the API contract, and run the staging race/payOS regression matrix. B02 APIs do not depend on the retired `OWNER_TAKEAWAY_CASH_ENABLED` creator flag.
4. Have Gemini remove the retired owner-assisted UI caller, then remove only the compatibility quote response in a separate reviewed change.
5. Run staging B02 browser and real provider cancellation/reconciliation acceptance before enabling the owner confirmation action. Production requires its own authorized operational rollout.

## Rollback and monitoring

Disable owner confirmation entry and gate the B02 route if stopping writes is required; the old H01 flag does not disable B02 APIs. Retain all evidence. Retry the same idempotency key for uncertain requests; never collect twice. Monitor `payment_reconciliation_events`, pending outbox, `payment_exception`, duplicate request conflicts, provider cancellation failures and cash-vs-bank daily reconciliation. Rollback is a forward code/config change; do not delete receipts, payments, inbox events, migrations or operation requests. Cash refund/void remains unsupported, as in existing reporting.

## Gates

| Gate | Status |
|---|---|
| Owner-only auth/store scope | PASS local |
| Existing pending TAKEAWAY order only | PASS local |
| Atomic cash receipt + canonical paid + FIFO/outbox | PASS local |
| Idempotency and 20/50 concurrency | PASS local |
| No payOS regression | PASS local |
| payOS race/late evidence handling | PASS local; hosted NOT MEASURED |
| FIFO once / cash revenue once | PASS local |
| Existing customer paid view/realtime fallback | PASS contract/local poll path; B02 browser NOT RUN |
| Handoff contract | PASS |
| No UI files modified by B02 | PASS; pre-existing H01/UI changes remain |
| H01 independent creator removed from active backend | PASS with compatibility stub for Gemini |
| Final cleanup typecheck/lint/build | PASS |
| Production/staging migration/provider gate | BLOCKED; not executed |
