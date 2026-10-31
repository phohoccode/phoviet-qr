# ORDER_CANCELLATION_C01 — read-only audit

Baseline: `f720ab0`, 2026-10-31. Worktree already contains P02 backend and Gemini changes to order cards/detail/filter/observer and UI tests. Those changes are retained. This audit was written before C01 backend edits. No hosted operations are authorized.

## Actual call graph and reuse decisions

OwnerOrdersView → useOwnerOrderActions → features/owner/api-client → owner mutation route → requireApiOwner → owner-service → owner-database → p3_owner_orders_execute. Existing commands are claim/ready/complete; no cancel. List and sync share the P02 exact count/cursor/window semantics. Guest tracking uses p3_order_execute/get, session bill uses p5_session_execute. Guests intentionally have no Broadcast transport: authorized snapshot polling/focus recovery is their existing delivery route (`GUEST_RT_BLOCKED`).

C01 will add POST `/api/owner/orders/[id]/cancel`, a dedicated service/RPC, and an owner-only detail projection for eligibility/metadata. Existing command, financial, guest serializers and P02 sorting remain intact. Reuse `operation_requests`, `order_events`, and `outbox_events`; cancellation reason/note belongs in protected order_events, never in guest projection or broadcast payload. No duplicate audit ledger is needed.

## Database invariants verified

- Dine-in orders use accepted/preparing/ready/completed/cancelled; ticket/service_date/accepted_at are immutable after acceptance. p3_order_guard increments version and updated_at. Items/history cannot be deleted through the business path.
- Session billing uses immutable line snapshots excluding cancelled; `outstandingOrders` excludes completed/cancelled. `p5_bill_version` fingerprints cancellation state. No tax/fee/promotion arithmetic exists in this bill. p2_session_view also excludes cancelled from payable total but keeps all orders in orderCount.
- A successful session settlement is unique and guarded against the exact bill snapshot; immutable receipts/checkout snapshots are separate tables. Current I02 allows paid checkout_pending before explicit close. Session open alone is therefore insufficient evidence of no prior collection.
- Runtime has no deposit/partial-payment/refund ledger. Financial evidence can exist in session_settlements/session_receipts/session_checkout_snapshots and order-linked payment_intents/payments/cash_receipts/reconciliation evidence. C01 will fail closed for any such related financial evidence, even a historical checkout snapshot from a cancelled checkout. No inference of unpaid from fulfillment status.
- Existing lock order is idempotency advisory → store NO KEY UPDATE → session → order. Acceptance, claim, ready, complete, checkout, settlement and close honor this order. Cancellation will take session UPDATE before order UPDATE, retain all session fields/guest grants, and recheck membership/financial state under the gate. No network calls while locked.
- `order_events` already has actor_id, before_state, after_state, created_at, and unique(order_id,version,event_type). C01 can store reasonCode/note/requestId/exception status and DB timestamp there; reuse immutable event/history permissions and add an immutability guard if missing.
- Owner Broadcast publisher currently whitelists order events but not order.cancelled. Add only the canonical cancelled topic to publisher/parser. Broadcast has event ID/type/aggregate/version/time only. Voice emits accepted/ready/receipt notifications, so cancellation should remain silent.

## Race and integration decisions

Cancel/ready/complete/claim/settle/close serialize through store then session then order; expectedVersion still applies. Same-key replay must return the original result before status/version rechecks, after authorization. Different keys against an already cancelled row return a clear conflict. Faults after update but before audit/outbox/result roll back the whole RPC.

Cancelled rows leave queue and enter history using existing predicates; total/counts and row revisions update on P02 sync without a page reset. Ticket tuple and history ordering (creation time) stay unchanged. Cancelling does not close a session, revoke the exclusive holder or cancel any other round. Checkout/receipt snapshots cannot be rewritten; any prior snapshot blocks C01 conservatively.

## Scope and pending evidence

No UI edits. No takeaway cancellation, refunds, completed cancellation, item-level cancellation, session cancellation or production deployment. Contract must be locked before implementation. Required local evidence: business/auth/CAS/idempotency/fault/races, P02 150-row reconciliation, owner Broadcast and guest scoped reads/polling, FIFO/billing/voice/payOS/cash regressions, disposable migration replay, lint/typecheck/build. Results will be recorded in the C01 QA matrix; they are not claimed here.
