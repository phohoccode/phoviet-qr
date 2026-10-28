# TABLE SESSION LIFECYCLE FIX01 — Codex audit

## Scope and ownership

The audit was performed on branch `main`, HEAD `27ce98b`, with the local Supabase target only. The Codex-owned scope is the server/API/service layer, forward-only SQL, contracts, and database integration tests. Existing Gemini-owned table UI changes in the worktree were left untouched; the only client-side change in this task is the typed owner API adapter and additive contract surface used for handoff.

| Area | Authoritative path | Owner |
|---|---|---|
| Owner table list/projection | `supabase/migrations/20261023000600_owner_table_qr_lifecycle.sql`, `src/server/tables/service.ts` | Codex backend; projection extended by FIX01 |
| PIN reveal/rotate | `src/server/table-sessions/pin-service.ts`, `supabase/migrations/20261024000900_six_digit_table_pin.sql` | Existing Codex backend |
| Paid checkout/close | `src/server/table-sessions/billing.ts`, `supabase/migrations/20261026000300_qr_quick_exclusive_i02.sql:254-315` | Existing Codex backend |
| Empty/expired close | `src/server/table-sessions/lifecycle.ts`, `supabase/migrations/20261028000100_table_session_lifecycle_fix01.sql` | FIX01 Codex |
| Owner presentation | `src/components/owner/tables/*` | Gemini; not changed by FIX01 |

## Root cause

1. `p2_session_view` derives `pinState='expired'` from `code_expires_at` while the table list selects sessions by `status in ('open','checkout_pending')`. An expired `open` row therefore remains a live table row and can still be labelled as serving. The PIN resolver correctly rejects reveal/rotate at `20261024000900_six_digit_table_pin.sql:198` when the status is closed or the PIN expiry has passed.
2. The existing paid close command is intentionally strict: `i02_close_session` requires `status='checkout_pending'`, the expected version, a successful settlement, zero outstanding orders, and a matching receipt/bill snapshot (`20261026000300_qr_quick_exclusive_i02.sql:275-286`). It cannot close an empty session because doing so would require a fake zero-value payment.
3. The live-session unique index (`table_sessions_one_live`) blocks `open` from creating a new session while an expired row still has status `open`. There was no owner-only command that could close that row safely.
4. Closing a session revokes guest access and deletes the PIN delivery in the same trigger (`20261024000900_six_digit_table_pin.sql:49-67`). Expiry alone does not execute that trigger. A PIN/grant expiry is therefore distinct from session closure.

## Independent expiry and financial states

- PIN/session-code expiry: `table_sessions.code_expires_at`; currently set to 24 hours on open at `20261024000900_six_digit_table_pin.sql:185-187`.
- Guest grant expiry: `guest_access.expires_at`; PIN verification caps it at the lesser of session expiry and 12 hours (`20261024000900_six_digit_table_pin.sql:151-153`).
- Browser context expiry: `guest_browser_contexts.expires_at`, independent of both session and grant.
- Session status: `open`, `checkout_pending`, or `closed`; only status transitions revoke all grants and remove PIN delivery.
- Financial state: `session_settlements`/`session_receipts` and takeaway `payment_intents`; these are checked independently before the new empty-close command.

## Implemented conclusion

FIX01 adds an owner-only, idempotent `close_empty` command. It may close an active or expired `open` session only when there are no orders, payment intents, successful settlement, or receipt. It never changes TTL, creates payment evidence, or reopens a closed row. A paid/checkout-pending session continues through the existing settlement and explicit paid close path. A new session is then opened through the existing PIN command and the existing live-session unique index.

The new owner list projection exposes server-derived lifecycle facts (`expiresAt`, `isExpired`, order/payment counts, `canCloseEmpty`, `canClosePaid`, `blockedReason`, and version) as informational state. The command rechecks every predicate under locks; the client must not authorize a close from a cached boolean.

## Race and isolation audit

The new RPC takes the same store-before-session lock order used by the existing lifecycle commands, then locks session orders before counting them. Request IDs are serialized by a store/request advisory lock and replayed from `operation_requests`; a second key observing a closed row receives `SESSION_ALREADY_CLOSED`. Owner membership and store/session/table foreign-key scope are checked server-side. Guest grants from the old session are revoked by the existing close trigger and cannot authorize a new session.

No linked, staging, VPS, or production database was modified. The forward migration was applied only to the disposable local Supabase target.
