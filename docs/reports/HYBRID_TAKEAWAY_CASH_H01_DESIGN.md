# H01 — design

Date: 2026-10-30. Baseline and call graph: [AUDIT](HYBRID_TAKEAWAY_CASH_H01_AUDIT.md). Physical cash is **owner_attested_cash**, never bank verification.

## Journeys and states

Guest QR → existing public checkout → pending_payment (no ticket) → verified payOS inbox/ledger processing → accepted/ticket → preparing → ready → existing pickup credential → completed. Public request/response defaults and provider authority stay intact.

Owner dashboard/orders → shared MenuPreviewSection/ItemDetailSheet/cart/review → authenticated server quote with no order write → collect physical cash → explicit “Đã nhận tiền mặt · Xác nhận đơn” → atomic accepted CASH order → same FIFO claim → preparing → ready → owner handoff → completed. No unpaid cash order, guest session/cookie/PIN, provider intent or public paid switch is created.

## Authority and boundary

`requireApiOwner` validates Auth remotely and RLS-protected owner membership. Routes derive storeId/authUserId; strict Zod input rejects authority fields. POST routes use exact Origin, no query, a 65,536-byte body limit and `withApiTrace`. Reconciliation GET uses the established JSON/error and private no-store contract. `h01_cash_execute` independently checks owner role/membership, including again after locking the store. New functions are invoker functions with fixed pg_catalog search_path; PUBLIC/anon/authenticated EXECUTE is revoked. Cash receipts have RLS and no browser read/write grant; service_role has SELECT/INSERT only. Secrets stay server-side.

`OWNER_TAKEAWAY_CASH_ENABLED=true` enables menu/quote/create and the dashboard entry. Default is off. Lookup, reconciliation and handoff remain available when disabled so existing collected cash can be resolved and fulfilled.

## Transaction and locks

`h01_cash_execute` takes the existing store/request advisory lock for create/lookup/handoff, looks up operation_requests, checks actor/operation/fingerprint, then applies existing per-owner rate buckets and locks stores FOR NO KEY UPDATE. Catalog/menu writers use this store gate too. Handoff locks the target order only after the store. No SKIP LOCKED or competing queue is introduced. Owner read limit is 120/min, write 30/min; a new accepted cash intent also consumes the existing takeaway store creation bucket (300/min). Exact committed replay returns before write throttling/admission checks.

Create validates accepting_orders AND accept_takeaway, current active category/item/availability, active variant, options/duplicates, bounded quantities and safe VND arithmetic. `menu_revision` and expectedTotalVnd must match the current authoritative quote. There is no consumable stock counter in this schema; availability is the existing boolean policy. No owner override is added.

One PostgreSQL transaction allocates `p3_service_date`/`p3_next_ticket`, inserts accepted order and frozen order_items, inserts cash_receipts, writes order_events plus durable outbox_events, and persists operation_requests.result_json. Any exception rolls everything back, including the ticket counter. Orders themselves are the queue. The existing claim function keeps its oldest `(service_date,ticket_no,id)` head selection and store-first lock hierarchy; only paid eligibility gains a narrow cash branch.

## Ledger and commit guards

`orders.order_source` defaults to guest_qr for old rows, is constrained to guest_qr/owner_assisted, and owner_assisted is TAKEAWAY-only. It is a source discriminator, not financial proof.

`cash_receipts`: UUID primary key; unique order_id; composite store/order FK; actor FK; positive safe-integer amount; fixed attestation; received_at. Index `(store_id,received_at,actor_id)` supports day/owner reconciliation. UPDATE/DELETE trigger rejects mutation; FKs restrict destructive removal. No historical payment ledger rewrite or cash backfill occurs.

`h01_cash_paid` requires owner-assisted TAKEAWAY, a matching store/order/amount receipt, and no payment_intent. Deferred `p4_paid_guard` requires receipt + ticket + supported lifecycle for cash; the original succeeded-intent/matching payOS payment evidence remains required for guest tickets. Cash cancelled/refund states fail closed: no automatic refund/void/delete path is implemented.

## Idempotency and uncertain outcomes

The UI reserves an intent UUID in localStorage, scoped to store and actor, before sending. Web Locks serialize reservations across tabs; unsupported/failed storage fails closed. The same serialized payload and UUID survive retry/remount. The server uses existing unique `(store_id,request_id)` operation_requests and an actor/operation/payload SHA-256 fingerprint. Exact replay returns the saved result; changed payload returns DUPLICATE_REQUEST_CONFLICT; a different actor is denied. Lookup returns only that actor's H01 create result. The saved result is the original accepted snapshot; current fulfillment remains available through owner order reads.

Timeout/5xx/auth/rate uncertainty keeps the intent and locks editing. The owner sees “Đã thu tiền thực tế, chưa xác định đơn đã ghi nhận” and “Không thu lại tiền”; recovery looks up the original key before exact retry. A deterministic input/availability/price rejection clears the rejected intent, shows the current total when supplied, and requires reviewing the cart and reconciling already-collected cash before a new confirmation. PRICE_CHANGED never silently records paid. Successful intent remains in storage until explicit order-more/reset, allowing another tab to converge.

## Handoff, notifications and accounting

The existing owner complete API adds `type: owner_cash`. Server/RPC require correct owner/store, `h01_cash_paid`, READY and version CAS. It writes completed and one actor/time/version order.completed event atomically. Deferred pickup completion guard requires that audit event with before=ready and after.method=cash. Same request replays; a fresh duplicate completion is rejected. Guest type=takeaway still invokes the original pickup service/code checks.

Cash uses the existing outbox shape, event IDs and domain topics. Publication occurs after commit; owner private hints and polling refetch authoritative snapshots. Voice receives the new paid order without assuming a payOS intent. This introduces no direct client financial update or synchronous publication requirement.

Revenue adds one CASH transaction per receipt to r01_owner_daily_revenue; PAYOS and existing dine-in settlement sources remain. Method sums aggregate transactions before joining lines, fixing multiplication by item count. Categories retain line snapshots; date windows use the existing store timezone/business-day implementation (Asia/Ho_Chi_Minh in local acceptance). Owner reconciliation groups receipt amount/count by business date and actor. Cash refund/void remains unsupported and blocked; refundSupport remains false. No new refund policy is inferred.

## API contract

| Endpoint | Contract |
|---|---|
| GET /api/owner/takeaway/cash-orders/quote | Authorized public-shape menu + store gates/timezone + current actor; flag required |
| POST /api/owner/takeaway/cash-orders/quote | `{command:{menuRevision,items,note}}` → authoritative total/itemCount/menuRevision; no order writes |
| POST /api/owner/takeaway/cash-orders | command + requestId + expectedTotalVnd + receivedConfirmed:true → OrderDetail; 201 on new **and exact replay**, consistent with current route |
| GET /api/owner/takeaway/cash-orders?requestId=UUID | actor/store scoped durable result or null; 200 |
| GET /api/owner/takeaway/cash-orders/reconciliation?businessDate=YYYY-MM-DD | actor/day receipt aggregates for authorized store; 200 |
| POST /api/owner/orders/:id/complete | existing endpoint, adds owner_cash command + requestId/expectedVersion |

All use ApiResponse `{data,error}`. Boundary validation is 400 (bounded body may be 413); existing OrderFault catalog validation is 422; unavailable variants/prices/admission/state and idempotency conflicts are 409; no auth 401, forbidden/origin/disabled flag 403, missing order 404, rate 429 with Retry-After, unknown infrastructure 500. Client treats unknown outcomes as unresolved cash and retains intent. Detailed source remains `src/server/orders/database.ts` and `src/server/security/api.ts`.
