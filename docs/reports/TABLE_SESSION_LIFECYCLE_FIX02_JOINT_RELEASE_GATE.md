# TABLE SESSION LIFECYCLE FIX02 - Joint release gate

## Decision

**GO for local source validation; overall release is NO-GO for the linked/hosted target until migration parity is cleared.**

The Codex fix is test-only and removes a false revenue failure. It does not change production SQL, payment state, RLS, or lifecycle authorization.

## Passed evidence

- Revenue report file: 3/3 passed after the fixture isolation fix.
- Revenue order-shuffle run: 3/3 passed with seed `20261027`.
- Full integration: 27 files, 191/191 tests, exit 0.
- FIX01/FIX02 lifecycle integration: 7/7 passed.
- Combined lifecycle + revenue: 10/10 passed.
- PIN/QR/billing focused integration: 42/42 passed.
- Unit suite: 31 files, 209/209 passed.
- Auth suite: 10 files, 55/55 passed.
- `npm run typecheck`: passed.
- `npm run build`: passed.
- Local migration list: exit 0 with `20261028000100` applied.
- Browser lifecycle E2E: UI1-UI10 PASS, console errors 0, exit 0.
- RPC definition audit: passed; `payments.paid_at` and `session_settlements.settled_at` remain the authorities.

## Open release items

- Final broad integration log: `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_BROAD_INTEGRATION_FINAL.log`.
- Linked migration inspection found remote history missing `20261028000100`; no remote apply was performed.
- Full lint: passed with `npm run lint`.
- No remote or production migration/deploy/push/merge was performed.

## Environment verdict

| Environment | Verdict | Evidence / condition |
|---|---|---|
| Local source + disposable Supabase | GO | 191/191 integration, UI1-UI10 browser E2E, typecheck, lint, build, focused lifecycle and revenue evidence |
| Linked Supabase project | NO-GO | Read-only migration list shows missing `20261028000100`; reconcile and review before any apply |
| Approved staging | NOT VERIFIED | No staging target was available or changed |
| Production/VPS | NOT VERIFIED / NO-GO | No deployment or production migration was authorized or performed |

## Release conditions

1. Release owner reconciles the linked migration history so `20261028000100` is present before any hosted deployment.
2. Review confirms the table-session API contract remains unchanged except for the documented test evidence.
3. Only after linked/staging review passes may the team promote the change; there is no new SQL rollout required for FIX02 source validation.
