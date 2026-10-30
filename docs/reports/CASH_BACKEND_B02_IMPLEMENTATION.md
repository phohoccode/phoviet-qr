# B02 implementation

## Shipped backend changes

- `supabase/migrations/20261030000200_existing_takeaway_cash_b02.sql` adds a guest cash-request record and immutable bank-reconciliation evidence, a server-only `b02_cash_execute` RPC, the shared cash paid invariant and audited updates to payment projection, FIFO eligibility, pickup issuance and daily revenue.
- `src/app/api/public/orders/[id]/request-cash-payment/route.ts` lets only the scoped guest request cash on the existing pending order.
- `src/app/api/owner/orders/[id]/confirm-cash-payment/route.ts` requires owner auth, Origin, strict JSON and stable idempotency key.
- `src/server/payments/takeaway-cash.ts` performs provider-clearance orchestration outside locks and invokes the atomic RPC. `PayosGateway.cancelUnpaidPayment` checks reference, amount, link, zero paid amount/transactions and terminal cancellation twice.
- Existing `cash_receipts` remains the physical attestation ledger; it is immutable and unique per order. B02 updates the existing `payment_intents` to the canonical succeeded state only inside the same transaction, then admits exactly one FIFO ticket and existing `payment.updated`/`order.accepted` outbox events.
- Existing customer `takeaway/paid` projection is reused with `paymentMethod: cash`; pickup credential issuance and code verification remain required. No JSX/Tailwind/shadcn file was changed for B02.

## H01 legacy cleanup

The independent H01 create/quote/menu path was removed from active backend use. `h01_cash_execute` now accepts only historical `lookup`, `handoff` and `reconcile`; `h01_cash_quote` is dropped in the B02 forward migration. The old create service, quote route and browser orchestration script were deleted. Applied H01 migration, receipts, historical evidence and the owner UI files remain for compatibility and audit. A compatibility quote response is retained until Gemini removes the retired UI caller; it performs no pricing or write.

## Transaction and race behavior

All final writes use store → payment intent → order locks. A stable request key is serialized by `operation_requests`. The RPC rejects a second receipt, wrong store/role/order state, expired/review-held intents, or provider evidence that can represent a payment. Cash and webhook admission share the ticket/outbox invariants. A signed late bank event is captured in `payment_reconciliation_events`, never counted as a second sale or ticket.

## Migration/rollback

Migration is additive and has drift preflight. It was applied only to the disposable local Supabase database. Production deployment requires the migration first, application second, then the Gemini UI rollout. Rollback is a forward fix that disables the endpoints/feature and preserves cash, bank and reconciliation evidence; no financial rows are deleted.

## Final verification and boundaries

Local focused B02/H01/migration: 21/21; selected backend regression: 82/82; auth: 69/69; unit: 244/244; final route generation, TypeScript, strict lint and production build passed. Counts overlap. See [QA matrix](CASH_BACKEND_B02_QA_MATRIX.md) and [release gate](CASH_BACKEND_B02_RELEASE_GATE.md). No B02 UI/browser acceptance or hosted/provider acceptance is claimed. Pre-existing H01/UI/env changes and unrelated asset deletions were preserved.
