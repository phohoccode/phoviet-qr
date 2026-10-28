# OWNER TAKEAWAY QUICK PIN FIX01 — release gate

## Decision and scope

**GO for the FIX01 feature on the verified local source/API/DB/browser target. NO-GO for blanket repository UI sign-off or hosted enablement.** Exact commands, exit codes and T01–T15 evidence are in the QA report. No push, merge, deployment, provider payment or hosted migration was performed.

## Outstanding severity

- **P0 source defects:** none identified by the completed FIX01 verification; retain the full payment/auth/state/tenant/expiry/idempotency constraints.
- **P1 hosted release gate:** staging/production secret delivery, migration baseline/ACL, proxy/HTTPS, multiple-replica configuration parity, hosted Auth and actual outbox delivery have not been tested for this change. Production enablement remains NO-GO until an operator verifies these gates. This is not evidence of a local source failure.
- **P1 existing UI regression:** three daily-revenue reconciliation-banner assertions fail because the unchanged banner component contains an unconditional `return null`. This component and its tests are identical to HEAD and are outside the permitted pickup backend/UI-wiring scope. Full UI suite is 463 passed / 3 failed, not all green. No test was removed or weakened.
- **P2 operating risk:** one configured PIN is shared by authorized owners in this deployment. Treat it as a credential, distribute narrowly and rotate after disclosure. Actor-wide DB throttling and existing order lockouts remain mandatory. The PIN does not replace verified payment, selected order context, Auth or physical staff checks.
- Existing unrelated documentation validator does not load the app's `@/` alias; this command is not used to claim application typecheck failure. Normal `npm run typecheck` is the relevant application check.

## Staging/deploy checklist

1. Review the forward migration and compare target `p4_pickup_execute` against the expected baseline. Stop on drift; do not overwrite unknown deployed SQL or edit applied migrations.
2. Back up through the existing reviewed deployment process. Apply the additive migration before deploying the server change. Old callers omit the flag and retain customer-only behavior; do not enable the ENV fallback while old replicas remain in service.
3. Keep `OWNER_TAKEAWAY_QUICK_PIN_ENABLED=false` initially. Leave the example PIN blank. Supply a private six-digit ASCII value through server secret configuration when approved, never through a frontend build variable or SQL.
4. Restart/redeploy all Node workers. Check the allowlisted warning for invalid configuration; never print the PIN to diagnose it.
5. In an approved staging fixture, repeat T01–T15 using real Auth, selected same-store paid READY takeaway, customer and owner proofs, different-store/public denials, retries/concurrency, credential expiry and brute-force limits.
6. Confirm HTTPS/same-origin cookie behavior, authenticated membership, trusted proxy header policy, service-role isolation, order audit and existing outbox/polling status on owner/customer. Scan client assets, response, logs and evidence for the configured test secret without writing it to artifacts.
7. Enable in a limited store/staff window and observe generic error/429 rates, reconciliation holds and duplicate completion counts. Do not introduce a new UI mode or relax a lock to make a test pass.

## Configuration rollback

Set `OWNER_TAKEAWAY_QUICK_PIN_ENABLED=false`, remove/rotate the private value, and restart/redeploy all replicas. Customer pickup proof continues to work. Stored idempotent success replays remain valid, but fresh quick-PIN attempts cannot authorize delivery. No order/payment/credential history should be reset or rewritten.

The forward SQL addition is inert without a server-verified true flag. A server rollback is therefore compatible; do not run a destructive down migration or restore an older function blindly. If SQL remediation is required, audit current definition/ACL and use a reviewed forward migration. Never reset a linked/production database.
