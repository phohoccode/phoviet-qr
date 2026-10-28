# TABLE SESSION LIFECYCLE FIX01 — Codex implementation

## Changes

- Added forward-only migration `supabase/migrations/20261028000100_table_session_lifecycle_fix01.sql`.
- Added owner-only `public.p5_session_lifecycle_execute('close_empty', input)`.
- Added `table_session_lifecycle_audit_log` with store/session/table/actor/reason/request/version/timestamp. It stores no PIN, browser token, grant proof, ciphertext, or payment payload.
- Extended `p2_managed_table_view` with an additive `sessionLifecycle` projection. The projection is read-only guidance; the RPC recomputes all state under row locks.
- Added `src/server/table-sessions/lifecycle.ts` and `POST /api/owner/table-sessions/:id/close-empty`.
- Added strict validation for `{ requestId, expectedVersion, reason: 'empty'|'expired', confirm: true }` and the typed adapter `closeEmptyOwnerSession` in `src/features/owner/api-client.ts`.
- Added contract/error types in `docs/contracts/types.ts` and API error mapping for `SESSION_STATE_CHANGED`, `SESSION_ALREADY_CLOSED`, `SESSION_HAS_ORDERS`, and `PAYMENT_PENDING`.
- Added real-DB coverage in `tests/integration/table-session-lifecycle.test.ts`.

## Command behavior

`close_empty` is accepted only for an owner in the session's store, with a matching session version and explicit confirmation. Under a transaction it:

1. serializes the command and checks an idempotency record;
2. locks the store, session, and existing session orders;
3. rejects `closed`, `checkout_pending`, stale version, active-versus-expired reason mismatch, any settlement/receipt, pending/review payment intent, or any order;
4. updates `open -> closed`, relying on the existing close trigger to revoke guest grants and remove PIN delivery;
5. records lifecycle audit and a metadata-only `table_session.closed` outbox event;
6. stores and returns the replayable result.

The existing paid close remains unchanged and still requires a successful settlement, matching bill snapshot, zero outstanding orders, and `checkout_pending`. `open` remains the existing PIN command; no combined close/open transaction was introduced. This keeps the release operation reviewable and prevents a failed close from creating a new session.

## Compatibility and safety

The list DTO addition is optional and additive. Existing bill DTOs and the paid settlement path are unchanged. `TableSummary.session` now reflects the base `TableSessionView` contract so stale/closed snapshots can be represented without widening the bill serializer. No existing migration was edited and no linked database was applied.

PIN rotation remains a credential rotation only. It does not change `code_expires_at` and therefore is not a session-renewal mechanism.
