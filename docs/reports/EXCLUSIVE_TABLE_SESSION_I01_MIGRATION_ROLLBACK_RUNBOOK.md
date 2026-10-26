# EXCLUSIVE TABLE SESSION I01 — migration and rollback runbook

## Preflight

Classify the Supabase project and migration history before applying. Read-only `supabase migration list --local` on 2026-10-26 showed local-catalog-only Ops migrations `20261025000200`–`00700` and source-only `20261025000800`, `20261026000100`, and `20261026000200`. Its Remote column describes the local catalog for this command; the linked hosted history remains unverified. Do not apply I01 to that drifted catalog. Reconcile the reviewed Ops migration set and verify the body/configuration fingerprints in the I01 preflight first. Do not reset, seed, or run destructive SQL on production.

The intended pipeline applies `20261026000200_exclusive_table_session_i01.sql` only after the audited baseline through `20261026000100`. The migration is transactional and uses a 3-second lock timeout. It aborts on unexpected `p3_order_execute` or `p5_session_execute` function drift. The disposable runtime test also proves drift abort and transaction rollback without leaving claim columns behind.

## Backfill and legacy sessions

Rows with one provable secure `order_requests.guest_access_id` are linked to that grant and `claim_version=1`. Sessions with existing orders but missing/ambiguous issuer linkage set `claim_recovery_required=true`; they remain serviceable for owner-assisted recovery and are never silently claimed by the next PIN visitor. Closed/paid evidence is not rewritten. Existing receipt capabilities and settlement/order history remain independent.

## Deploy and observe

1. Take a schema/function definition snapshot and verify target/store scope.
2. Apply the migration through the normal reviewed Supabase migration job.
3. Check `table_sessions` claim columns, one live session per table, RLS, service-role-only RPC ACL, and counts of `claim_recovery_required` rows.
4. Run the local/staging runtime suite and the browser suite with two isolated guest contexts. Confirm exactly one winner at 20/50/100 attempts, `TABLE_IN_USE` 409, checkout race, receipt read and recovery audit.
5. Monitor `TABLE_IN_USE`, `GUEST_GRANT_EXPIRED`, recovery challenge failures, outbox publication errors and receipt-read denials. Never log raw cookie/browser hash/challenge/order contents.

## Disable/rollback

Before commit, a failed migration rolls back atomically. After commit, do not drop claim columns, revoke evidence, or rewrite an applied migration. There is no I01 bypass feature flag in this implementation. To stop new dine-in orders, use the existing store dine-in admission switch and verify a new intent receives `STORE_NOT_ACCEPTING_ORDERS`; retain server-side claim/privacy checks, owner settlement and historical receipts. Pause the rollout and deliver a reviewed forward migration for defects. Reverting only the app while leaving the database unchanged does not remove I01 enforcement. If a source/target drift preflight fails, stop and reconcile definitions; never overwrite unknown deployed functions or reopen ambiguous sessions to the next PIN visitor.

## Owner recovery

The receiver obtains a challenge valid for at most five minutes using its already verified guest cookie. Staff confirms the receiver at the table; the authenticated owner submits the exact case-sensitive 43-character challenge, expected session version, reason and confirmation. The RPC locks the store/session, consumes the challenge once, revokes all other ordering/receipt grants, inserts an audit row, binds the new grant, and emits a metadata-only outbox event. Wrong-store owner, stale version, expired/revoked receiver, reused challenge and altered request key are denied. This action never closes/releases a bill or deletes transaction evidence. The API/RPC is implemented and tested in isolation; customer challenge display and the owner callback/input still require Gemini UI integration before operational use.

## Known blockers

The current linked target identity is not approved for this change; local source/catalog drift and missing managed Storage/Realtime schemas prevent a release-ready migration run. A02 hosted/browser, provider and scheduler gates remain separate operator responsibilities. Current verdict is **NO-GO for deployment**, with isolated source behavior **PASS**.
