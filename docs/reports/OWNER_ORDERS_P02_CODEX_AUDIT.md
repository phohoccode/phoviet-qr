# Owner Orders P02 audit

Starting HEAD `c18d9c9`; only pre-existing untracked `scripts/seed-order-pagination-local.mjs`. Read-only audit completed before implementation. The seed is retained unchanged.

Call graph: OwnerShell → OwnerOrdersView → useOwnerOrdersQuery → features/owner/api-client.getOwnerOrders → GET /api/owner/orders → requireApiOwner (verified Auth user + membership) → server/orders/owner-service.getOwnerOrders → executeOwnerOrder → p3_owner_orders_execute(list). All three tabs share this route/RPC. Voice runtime independently consumes list/detail (limit=1); billing/payment integration tests also consume the service. No existing search or virtual grouped list API.

Current list uses 50 in UI, permits 100 at validation/RPC, counts global operational badges only. `totalOrders={orders.length}` drives Tất cả. Refresh replaces all rows with first page. Cursor base64url JSON v1 validates store/view/type/status and tuple shape, but is unsigned/non-expiring. The SQL uses one extra row, queue service_date/ticket_no/id ASC, history/payments order created_at/id DESC. Equal ticket within a store/service day is prohibited by a unique constraint; unique ID remains a complete ordering tie-breaker. History equal timestamps are possible. No OFFSET.

Refresh entry points: initial mount; tab/type/status scope; shared owner Broadcast hints (200ms debounce); reconnect/join; fallback polling 6s; live safety 30s; visibility/online recovery; header manual refresh; order mutations/dialog refresh. Existing controller and private transport/voice are preserved.

Counts must use one order ID and the exact visibility predicate (including payment holds). Dine-in payment derives from session settlement, and takeaway/cash UI fields derive from intents/receipts: order.version alone cannot fingerprint rows. Deleted orders are prohibited by immutable history guards; reconciliation should still remove missing IDs defensively.

Existing indexes: orders_owner_queue(store_id,service_date,ticket_no,id) for accepted/preparing/ready; orders_owner_history(store_id,created_at DESC,id DESC) for completed/cancelled; orders_owner_exceptions_order for pending_payment/payment_exception. Broader review-held active/completed takeaway may need additional access; evaluate measured plans before adding indexes. Exact counts require server aggregate, not fetching all summaries to Node. Store-wide counters already scan all store orders.

Baseline production build and measured local RPC/HTTP evidence are recorded in the QA matrix/evidence artifacts as they complete. No live production claim. Main risks: stale loaded pages, payment-derived state, page/refresh interleaving, expiry/filter scope, exact count cost and UI's old loaded-only label. Locked contract is published in ../handoffs/OWNER_ORDERS_P02_API_CONTRACT.md before changing owned source files.
