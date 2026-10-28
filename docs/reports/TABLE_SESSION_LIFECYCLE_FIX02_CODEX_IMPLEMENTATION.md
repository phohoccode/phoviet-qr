# TABLE SESSION LIFECYCLE FIX02 - Codex implementation

## Change set

The implementation is deliberately small and forward-only:

1. Updated `tests/integration/reports/daily-revenue.test.ts` to pass the existing optional `takeaway` channel filter for the takeaway-only assertion.
2. Added an inline explanation documenting why the filter is required when the file shares a store fixture and the first test settles dine-in on the same business date.
3. Extended `tests/integration/table-session-lifecycle.test.ts` with cancelled and completed historical-order cases; the fixture creates valid claimed order snapshots and verifies `SESSION_HAS_ORDERS` without weakening production constraints.
4. Left the installed revenue RPC, settlement tables, RLS, payment authority, and FIX01 migration unchanged.

The existing FIX01 backend remains the lifecycle implementation:

- `POST /api/owner/table-sessions/{sessionId}/close-empty` is owner-authenticated, same-origin checked, idempotent, and server-authorized.
- `POST /api/owner/tables/{tableId}/sessions` opens the next session and issues a fresh PIN after the previous session is closed.
- Paid sessions must use the existing bill/settlement/close path; no synthetic zero payment is created.

## Why no migration was added

The database function already has the correct semantics and the local function definition matches migration `20261027000700_daily_revenue_r01_reconciliation.sql`. The observed sum is the expected result for an unfiltered day report. A migration would weaken the report or hide valid cross-channel revenue.

## Files changed by Codex in FIX02

- `tests/integration/reports/daily-revenue.test.ts`
- `tests/integration/table-session-lifecycle.test.ts`
- `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_ROOT_CAUSE.md`
- `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_IMPLEMENTATION.md`
- `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_QA_MATRIX.md`
- `docs/handoffs/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_GEMINI_HANDOFF.md`
- `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_JOINT_RELEASE_GATE.md`

Gemini-owned UI files were not edited in this FIX02 change.
