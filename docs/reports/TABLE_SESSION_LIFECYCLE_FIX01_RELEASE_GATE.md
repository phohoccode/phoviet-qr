# TABLE SESSION LIFECYCLE FIX01 — release gate

## Decision: NO-GO

The local backend change is implemented and its focused database tests pass, but release is **NO-GO** until the independent repository failures are resolved and the migration is reviewed/applied through the authorized deployment process.

## Gate status

| Gate | Status | Evidence / next action |
|---|---|---|
| Forward-only migration reviewed | PASS locally | `20261028000100_table_session_lifecycle_fix01.sql`; additive table/function/projection only |
| Local migration applied | PASS | Local Supabase only; no linked/remote apply |
| Lifecycle DB tests | PASS | 5/5 real DB tests |
| Existing PIN regression | PASS | 7/7 |
| Typecheck | PASS | `npm run typecheck` |
| Codex lint scope | PASS | Lifecycle route/service/validation/contracts/test |
| Broad integration | NO-GO | 188/189; daily revenue test fails (`777` expected, `25467` received) |
| Full lint | NO-GO | Existing Gemini-owned explicit-`any` findings at `TableBillSettlementSheet.tsx:1410,1412` and lifecycle UI test line 43 |
| Gemini UI integration | NO-GO | Browser smoke reached UI1 but stopped on a Gemini-owned stale copy assertion; UI contract and acceptance fixture need alignment |
| Staging/production migration | NOT RUN | Requires explicit deployment review; no deploy/apply performed |
| Hosted realtime/payOS/receipt verification | NOT RUN | Must run environment-specific smoke and rollback checks |

## Rollout requirements

Before GO, rerun the full integration suite with the daily-revenue regression fixed or explicitly adjudicated, clear full lint, run browser contract smoke for owner table list → close-empty → refresh → open-new, and verify the new RPC is present with service-role-only execution on staging. Capture migration history, outbox publication, guest revocation, receipt preservation, and rollback evidence. Do not change the TTL or use PIN rotation as a workaround.

No commit, merge, push, deployment, or linked Supabase application was performed by this task.
