# ORDER_CANCELLATION_C01 — LOCKED v1

Locked 2026-10-31 after read-only audit, baseline `f720ab0`. Codex owns SQL/RPC/API/services/contracts/data tests. Gemini owns OrderDetailPanel/dialog/drawer/UI hooks/UI tests. Build UI against this document; do not invent cancellation endpoints or edit the data hook concurrently. No JSX/CSS changes are part of C01.

## Mutation

`POST /api/owner/orders/{orderId}/cancel` — verified owner membership; same Origin, no query parameters, JSON body <=4 KiB, private/no-store. Owner/store identity comes only from server auth. UUIDs follow existing order validation.

```json
{
  "requestId": "10000000-0000-4000-8000-000000000001",
  "expectedVersion": 3,
  "reasonCode": "OUT_OF_STOCK",
  "note": "Không còn nguyên liệu để phục vụ",
  "acknowledgePreparation": true
}
```

`reasonCode`: CUSTOMER_REQUEST, ORDER_MISTAKE, OUT_OF_STOCK, UNABLE_TO_SERVE, OTHER. `note` is optional/null, max 500 input characters; strip C0/C1 control characters and trim; empty becomes null. OTHER requires a nonempty normalized note. No HTML interpretation. `expectedVersion` is a positive safe integer. `acknowledgePreparation` is required boolean: must be true for preparing/ready; UI must show the server warning before confirmation. Unknown fields, ownerId/storeId/amount/status and partial/item cancellation are rejected.

Success envelope `{data,error:null}`:

```ts
type CancelOwnerOrderResult = {
  order: OrderDetail & { cancellation: OwnerOrderCancellationView };
  cancellation: {
    eventId: Id; requestId: Id; reasonCode: OrderCancellationReason;
    note: string|null; cancelledBy: Id; cancelledAt: IsoTimestamp;
    previousStatus: 'accepted'|'preparing'|'ready';
  };
  revalidate: { tableSessionId: Id; billVersion: string };
};
```

`order` has status cancelled, incremented version and the original ID/ticket/service day/accepted timestamp/items/total. Total is the historical order value, not the recalculated session bill. Re-fetch the authorized session bill indicated by revalidate; do not subtract client-side. This command never closes the session or changes another order/guest grant. Cancellation metadata is owner-only. Guest views receive cancelled status and their authorized bill, without internal reason/note/actor/audit.

## Eligibility without preflight/N+1

Existing GET `/api/owner/orders?...&orderId={id}` and POST `/api/owner/orders/sync` with orderId return `detail.cancellation` using the same server guard as the command. Additive `OwnerOrdersView.detail` typing allows absence for older responses/mocks; after C01 migration it is supplied on every selected owner detail. No eligibility lookup per list row. Other existing mutation responses may omit it; revalidate the selected detail before offering another action. Missing eligibility means disabled, never infer it from order.status alone.

```ts
type OwnerOrderCancellationView = {
  canCancel: boolean;
  blockedReason: 'TAKEAWAY_NOT_SUPPORTED'|'ORDER_ALREADY_CANCELLED'|
    'ORDER_NOT_CANCELLABLE'|'SESSION_NOT_ACTIVE'|'SESSION_CHECKOUT_PENDING'|
    'PAYMENT_REVIEW_REQUIRED'|null;
  warning: 'PREPARATION_STARTED'|'READY_TO_SERVE'|null;
  record: CancelOwnerOrderResult['cancellation']|null;
};
```

| Situation | Enabled / warning |
| --- | --- |
| Dine-in accepted, active open session, proven unpaid | yes, no preparation warning |
| Dine-in preparing, same guards | yes, PREPARATION_STARTED; require acknowledgment |
| Dine-in ready, same guards | yes, READY_TO_SERVE; require acknowledgment |
| Takeaway, including unpaid | no, TAKEAWAY_NOT_SUPPORTED |
| Cancelled / completed / other status | no, ORDER_ALREADY_CANCELLED / ORDER_NOT_CANCELLABLE |
| Expired/closed/missing session | no, SESSION_NOT_ACTIVE |
| checkout_pending | no, SESSION_CHECKOUT_PENDING |
| Any settlement/receipt/order-linked financial evidence or prior checkout snapshot | no, PAYMENT_REVIEW_REQUIRED |

Historical checkout snapshots remain immutable and block C01 even if checkout was later abandoned; they do not prove payment, but C01 conservatively requires review. Deposits/partial payments/refunds have no supported ledger in the present schema and cannot be cleared/bypassed with this endpoint. Finances needing refund are C02 scope.

Eligibility is advisory at read time; the command rechecks all guards under store → session → order locks and uses expectedVersion. An expired PIN/session cannot be extended by cancellation. Store acceptance pause does not prevent resolving an existing otherwise eligible order.

## Errors and replay

Existing `{data:null,error:{code,message,details?}}` envelope:

| HTTP / code | Meaning |
| --- | --- |
| 400 VALIDATION_ERROR | Invalid reason/note/fields, missing required acknowledgment |
| 401 UNAUTHORIZED | No verified owner session |
| 403 FORBIDDEN | No membership, foreign Origin, or another actor attempts idempotency replay |
| 404 ORDER_NOT_FOUND | Unknown order or outside authenticated store |
| 409 INVALID_STATE_TRANSITION | Takeaway or ineligible status |
| 409 ORDER_ALREADY_CANCELLED | Already cancelled by a different command |
| 409 ORDER_VERSION_CONFLICT | Stale expectedVersion |
| 410 SESSION_EXPIRED | Session inactive/expired/closed |
| 409 SESSION_CHECKOUT_PENDING | Checkout has started |
| 409 PAYMENT_REVIEW_REQUIRED | Financial state cannot be proved unpaid |
| 409 DUPLICATE_REQUEST_CONFLICT | Same store/requestId reused for different payload/order/action |
| 429 RATE_LIMITED | Existing owner write limiter; Retry-After |
| 500 INTERNAL_ERROR | Uncertain failure; retry the same immutable command/key |

Same store/actor/requestId/action/order/normalized payload returns the original successful result, even after the version/state changes. Authorization is rechecked before replay. Retries do not add an audit or event. New key against cancelled returns conflict. Preserve requestId and original expectedVersion on uncertain network results.

## Refresh/privacy and ownership

One committed `order.cancelled` order_events/outbox event. Owner private channel receives the existing six-field invalidation envelope only; parser recognizes the new type. Owner P02 sync removes cancelled from queue and inserts it into history by original creation order, preserving loaded boundaries. No ticket reuse, observer changes, forced page reset or new subscription. Voice does not announce cancellations.

Guests retain the existing authorized polling/visibility/focus recovery route; there is intentionally no guest Broadcast channel/JWT in this app. Re-fetch authorized order/bill snapshots, never infer payment or amounts from hints. The previous session/another browser has no added access. Broadcast outage cannot roll back the command; existing polling reads authoritative DB state.

UI implementation/visual acceptance and staging QA remain Gemini/release tasks. Backend handoff includes exact types, response examples and this enabled/disabled matrix; staging deployment still requires user approval.

### Integration review for Gemini (v1 clarification, no signature change)

The concurrently added `src/components/owner/orders/order-cancellation-types.ts` currently enables cancellation from status/payment fallback when `order.cancellation` is missing. That contradicts the locked missing-eligibility rule above. Remove that permissive fallback and keep the action disabled pending a fresh selected owner detail. A dine-in unpaid status does not reveal checkout/session/financial evidence. No backend bypass is exposed (the command still rejects), but the UI should not promise eligibility that it cannot verify. Codex does not edit this Gemini-owned adapter or its UI tests.

The dialog confirmation must also require current server `canCancel`, including if eligibility changes while the dialog is open. Existing C01 render tests pass with status-only fixtures; update those fixtures with server metadata and cover absent/null eligibility explicitly before UI acceptance. No request/response signature changes are required.
