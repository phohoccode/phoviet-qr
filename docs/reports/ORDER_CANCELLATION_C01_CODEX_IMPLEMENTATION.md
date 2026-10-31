# ORDER_CANCELLATION_C01 — implementation

Baseline `f720ab0`, local Supabase only. The C01 migration is additive: `supabase/migrations/20261031000200_order_cancellation_c01.sql`. No previous migration was edited and no hosted database was touched.

## Backend changes

- Added `p3_owner_order_cancelability(orders, table_sessions)` and `p3_owner_order_cancel(jsonb)`. The command accepts only dine-in `accepted`, `preparing`, or `ready` orders with an active open session and no settlement, receipt, checkout snapshot, payment intent/ledger, cash receipt, or reconciliation evidence. It rechecks all guards under store → session → order locks.
- Added `POST /api/owner/orders/[id]/cancel`, strict reason/note/acknowledgment validation, server-owned store/actor identity, expected-version CAS, owner write rate limiting, and same-key idempotent replay through `operation_requests`.
- Reused `order_events` and `outbox_events`. Each successful cancellation writes one protected `order.cancelled` audit row (actor, previous state, reason, note, request, session/bill evidence) and one canonical outbox event in the same transaction. Ticket, service date, accepted time, line snapshots, session and other rounds are retained.
- Added owner-only cancellation metadata to the selected order detail used by P02 list/sync responses. It is not added to guest projections. P02 exact count/cursor/window behavior stays unchanged: queue rows leave the active window, history receives the cancelled row in creation order, and bill version changes from the canonical database aggregate.
- Added `order.cancelled` to the realtime type/publisher allowlist. The existing private owner channel receives only its normal six-field invalidation envelope; the controller performs an authoritative sync. Guests continue their existing scoped polling/focus route. Voice does not announce cancellations.
- Added contract/types, error codes, service/database/API client wiring, protected audit immutability trigger, and unit/auth/integration/realtime/migration tests.

## UI handoff

Gemini-owned `OrderDetailPanel`, `DineInCancelOrderDialog`, action hook and UI tests are consumed without changing their JSX/CSS in this implementation. The dialog sends the locked reason code, note, expectedVersion and preparation acknowledgment. The server remains the authority when eligibility becomes stale.

Final integration inspection found a UI contract mismatch: the adapter enables cancellation from status/payment when server eligibility is absent, and dialog confirmation does not itself require current eligibility. These remain Gemini-owned follow-ups explicitly recorded in the locked contract and release gate. The 18 existing UI tests pass, but do not prove this fail-closed requirement. Backend acceptance is separate from UI/release acceptance.

## Migration and recovery

The additive migration was applied only to local Supabase. The migration suite replays the entire chain in a randomly named disposable database, verifies transaction rollback, rejects unexpected P02 source drift, and tests rerun/CRLF/ACL behavior. Existing 300 `LOCAL-PAGINATION-V1` orders were preserved; C01 fixture stores and injected fault functions were removed.

For staging, verify migration history and P02 source first, then apply the new migration using the normal managed Supabase migration process and rerun the acceptance matrix. No hosted migration was executed here. On pre-commit failure, the migration transaction rolls back. Once cancellations have committed, retain orders/audit/outbox and use an additive forward fix; do not reverse cancellation rows or delete financial/history records as a rollback strategy. There is no automatic business undo or refund in C01.

## Final local verification

Final focused C01/migration/realtime/P02 integration run: 4 files/16 tests PASS. Billing/payOS/cash regression run: 4 files/79 tests PASS. Focused auth: 4 PASS; unit: 3 PASS; Gemini UI rendering/resolver: 18 PASS with the contract limitation above. Production-build HTTP chain: 10 cases PASS. Typecheck, lint, build and `git diff --check` PASS. Full earlier suite results and unrelated UI failures are documented in the QA matrix.

## Deliberate exclusions

Takeaway cancellation, completed/cancelled cancellation, item/session cancellation, refunds/voids, partial payments, deposits and payment-webhook simulation remain blocked. Historical checkout snapshots conservatively block C01 even when checkout was later cancelled; resolving that financial policy belongs to C02. No queue ticket is deleted or reused, no session is closed, and no guest capability is expanded.

