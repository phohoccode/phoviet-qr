# B02 — Cash on an existing pending takeaway order

Status: implementation contract, 2026-10-30. Codex owns migrations, server/API and contract schemas. Gemini owns JSX/CSS/client hooks and visual QA. Do not edit `docs/contracts/types.ts` or `src/lib/validations/orders.ts` concurrently with Codex.

## Guest request

`POST /api/public/orders/:id/request-cash-payment`

JSON `{ "requestId": "<uuid>" }`, existing HttpOnly guest browser cookie, same Origin and JSON content type. The order must belong to that browser capability. This persists `cashPaymentRequested=true` on the same order; it never creates an order, paid receipt or FIFO ticket. Repeating the request is safe. 200 returns the current `OrderDetail` in the standard `{data,error:null}` envelope. Guest request has no authority to settle payment. Requests cannot silently switch back to an already cancelled bank QR; a later payOS choice needs a separately specified provider-safe resume flow.

## Owner confirmation

`POST /api/owner/orders/:id/confirm-cash-payment`

JSON `{ "requestId": "<uuid>", "receivedConfirmed": true }`, authenticated owner session, exact same Origin. Keep the UUID through timeout/retry. Store, actor and amount come from server authority. 200 returns the same `OrderDetail` after settlement, including exact same `id`, `payment.kind="takeaway"`, `payment.status="paid"`, `payment.intentStatus="succeeded"`, `paymentMethod="cash"`, `status="accepted"` and the assigned ticket. Retry with the original key returns the recorded resource; a new key for an already settled order returns 409. Never ask the owner to collect cash again after an uncertain HTTP result; retry the same key and read existing owner detail.

Owner may confirm without an earlier guest request; the owner command persists the cash intention first. Provider reconciliation/cancellation runs outside the DB transaction, then the atomic final RPC rechecks all conditions. No remote call occurs inside DB locks. If a QR was created or creation may have started, provider status must match the stored reference/amount/link, cancellation must be terminal and no money/transactions may have been received. Timeout, partial payment, PAID/PROCESSING or contradictory evidence blocks confirmation with `PAYMENT_REVIEW_REQUIRED` (409). Cancellation does not prove a customer cannot later transfer to a stale QR: late signed bank evidence is retained for reconciliation, never counted twice as sales.

## Read projections

Existing guest reads remain `GET /api/public/orders/:id`, `?includePickup=true` and `GET /api/public/payments/:intentId`. Existing owner reads remain `GET /api/owner/orders?view=exceptions&orderId=:id`; pending orders already belong to `exceptions`. Additive takeaway summary/detail fields:

```ts
paymentMethod?: 'cash' | 'payos';
cashPaymentRequested?: boolean;
canRequestCash?: boolean;
canConfirmCash?: boolean;
```

Payment projection adds `paymentMethod`, `cashPaymentRequested`, `canRequestCash`. `canConfirmCash` is eligibility metadata only, not authorization and not proof of provider cancellation; the owner POST always verifies membership and reconciles provider state. No admin actor, receipt audit or bank transaction details are exposed through guest reads. DB canonical order states remain `pending_payment/accepted/preparing/ready/completed/cancelled/payment_exception`; intent states remain `pending/succeeded/expired/exception`. No new cash-specific order kind.

## Events and customer transition

Atomic cash acceptance emits existing `payment.updated` for the existing intent and `order.accepted` for the existing order. Existing private outbox routing, authorized snapshots and poll fallback read canonical paid state. `use-takeaway-payment.ts` polls order snapshots every 5s; `paymentUiFromOrder` already maps a paid takeaway with ticket to `paid`. Gemini should reuse the existing success/order view. Pickup credential issuance/recovery and code verification remain required for these guest orders; no H01 phone-free handoff bypass.

## Errors

200 success/retry; no 201 (no order is created). 400 malformed JSON/schema (`VALIDATION_ERROR`); 401 missing owner/guest cookie; 403 invalid Origin/membership; 404 scoped order not found; 409 invalid lifecycle, key conflict, or `PAYMENT_REVIEW_REQUIRED`; 422 domain validation where existing order APIs use it; 429 bounded rate limit; 500 uncertain backend failure. Error envelope remains `{data:null,error:{code,message,...}}`. No provider response/secret is echoed.

## Store gate and compatibility

The existing payOS flow settles pending orders accepted before a store/channel pause. B02 follows that policy: pause blocks new checkout, not settlement of a valid unexpired pending order. B02 must reject expired/cancelled/paid/review-held/dine-in orders. H01 historical receipts and applied migrations remain; legacy creation is retired after B02 tests, while any historical handoff/reconciliation dependencies are retained explicitly.
