# B02 backend audit

2026-10-30; branch `main`, HEAD `2279ce42dd337c89860be87372082f879ff0156d`. Dirty H01 implementation, UI changes and untracked evidence predate B02. Baseline hashes were captured outside the repository; no reset/clean/checkout. No AGENTS.md exists in repository ancestors. UI files are read-only for B02.

## Traced flow

- `src/app/api/public/orders/route.ts` → `src/server/payments/service.ts:createCustomerOrder` → `p4_checkout`: server menu snapshot, immutable lines, unique intent/reference, browser-bound `takeaway_requests`. No ticket until paid. Ten-minute intent TTL.
- `provisionPayment` → `PayosGateway.createPayment`; persisted lease/reference makes uncertain requests recoverable. `p4_payment_execute` provides read, provision/attach, expire, observe and worker jobs.
- `src/app/api/webhooks/payments/[provider]/route.ts` → SDK signature verification → `p4_ingest` immutable inbox → `p4_process`. Lock order: inbox → store NO KEY UPDATE → intent → order → provider transaction advisory key. Ledger, succeeded intent, ticket, accepted order and outbox commit together.
- `p4_order_payment_held` blocks queue/pickup for reconciliations. Late/extra bank evidence is retained as inbox exception. B02 will add an explicit reconciliation ledger and a cash winner check, without bypassing signature verification.
- Guest `GET /api/public/orders/:id`, payment reads and private tracking validate the browser hash/proof. `src/components/customer/payment/use-takeaway-payment.ts` and `src/features/realtime/payment-snapshot.ts` use `takeaway/paid` plus issued ticket for existing success. These files will not be modified.
- `src/app/api/owner/orders/route.ts` → `requireApiOwner` → `p3_owner_orders_execute`. Store-scoped `exceptions` view already includes pending payment detail. Mutations check exact Origin, JSON schema, membership and version/key.
- `src/server/pickup/service.ts` / `p4_pickup_execute` issue, recover and verify encrypted pickup credentials; B02 guest cash must retain this workflow. H01 only permits phone-free handoff for historical `owner_assisted` orders.
- `r01_owner_daily_revenue` uses provider `payments` and H01 immutable `cash_receipts`, business-day boundaries and per-transaction method aggregation. Extend receipt eligibility, not duplicate payment sources.

## Design decisions before implementation

Use existing `cash_receipts` for physical-cash attestation, plus a persistent cash request/provider freeze record. Generalize paid invariant for a guest order with exactly one cash receipt and its existing succeeded intent. Add a common admission function for payOS and B02 (one ticket and the existing two outbox topics). Preserve old owner-assisted receipt semantics and existing pickup-code privacy.

Owner confirmation must freeze new provider provisioning, then query/cancel an existing or uncertain provider request. Only a terminal cancellation with zero received amount/transactions, or proof that provisioning never started, permits cash. All final conditions are rechecked under store → intent → order locks. Signed bank events arriving after cash settlement are immutable reconciliation evidence and do not create another settled ledger/ticket/sale.

Store acceptance gates currently apply at checkout; payOS settlement does not re-check the gate. Cash follows the same rule for existing valid pending orders. Expiry and reconciliation holds remain mandatory. No automatic refunds, production migration, deployment or UI editing is authorized by this implementation.

## H01 cleanup boundary

H01 independent creation lives in `src/app/api/owner/takeaway/cash-orders`, `src/server/orders/owner-cash.ts`, `src/lib/validations/owner-cash.ts`, SQL `h01_cash_execute` menu/quote/create/lookup branches and H01-specific tests/scripts. UI still imports the legacy client contract and is owned by Gemini, so remove only proven-unused backend branches/endpoints after B02 verification, preserve any compatibility stub needed for typecheck with a documented retirement boundary. Never remove applied migration, immutable receipts or historical documents/evidence. Historical handoff/reconciliation remains necessary while legacy orders exist.

## Validation environment

Disposable local Docker Supabase `supabase_db_qr-ordering-p1c02-local` is running. Local RPC definitions were captured read-only and matched H01-era definitions before generating the additive migration. Hosted production/provider behavior is not claimed by local tests. See the QA matrix for executed results after implementation.
