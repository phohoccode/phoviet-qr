# TABLE SESSION LIFECYCLE FIX02 - Codex to Gemini handoff

## Owner operation: refresh a table session

## `sessionLifecycle` contract

For a live table session, `GET /api/owner/tables` may include a nullable `sessionLifecycle` projection. It is omitted or `null` when the table has no live session. The object contains server-derived informational fields:

```text
sessionStatus, expiresAt, isExpired, orderCount, outstandingOrderCount,
paymentStatus, hasPaymentIntent, hasSuccessfulSettlement, canCloseEmpty,
canClosePaid, canOpenNew, blockedReason, version
```

`version` is the optimistic-concurrency token. `expiresAt` and all `can*`/`isExpired` values are hints for rendering only; the close/open RPC rechecks state under database locks. A closed session is not returned as a live table session after refetch.

1. In the owner table list, open the affected table's details.
2. If the session is empty, use **Kết thúc phiên trống**. If the PIN/session code has expired and there are still zero orders, use **Kết thúc phiên hết hạn**.
3. Confirm the dialog. The client calls `POST /api/owner/table-sessions/{sessionId}/close-empty` with the current `expectedVersion`, a UUID `requestId`, the server-appropriate reason (`empty` or `expired`), and `confirm: true`.
4. Refetch the table list after success or any `409` state/version error.
5. Click **Mở phiên**. The existing `POST /api/owner/tables/{tableId}/sessions` creates a new session and returns a new six-digit PIN.

The close request is:

```json
{
  "requestId": "uuid",
  "expectedVersion": 1,
  "reason": "empty",
  "confirm": true
}
```

Use `reason: "expired"` only when the server reports the code has expired. A successful response is a sanitized `SessionLifecycleResult` with `action: "close_empty"`, the table identity, a closed session (`status: "closed"`, `closedAt`, `version`, `orderCount: 0`, `totalVnd: 0`), and the same `closedAt`; it contains no PIN, guest token, grant proof, or payment secret. The same request ID and payload replays the same result.

Do not use PIN rotation as a session refresh. Rotation changes only the credential and does not extend the session TTL or create a new session ID.

If the session has orders, a pending payment, a successful settlement, or a receipt, the empty-close command must be rejected. The owner must finish service, settle the bill, and use **Hoàn tất & Giải phóng bàn** before opening the next session. This preserves the financial audit trail and prevents old guest grants from carrying forward.

## UI integration notes

- `canCloseEmpty`, `isExpired`, and `canOpenNew` are presentation hints only; never authorize from cached state.
- Preserve the same `requestId` for a retry after an ambiguous network response.
- On `SESSION_STATE_CHANGED` or `SESSION_ALREADY_CLOSED`, refetch and discard the stale snapshot.
- After close, render the table as vacant and expose **Mở phiên**.

## Safe actions for domain errors

| Error | Safe UI action |
|---|---|
| `SESSION_HAS_ORDERS` | Keep the session open; show the safe order count and send the owner to bill/order completion. Never auto-close or open a new session. |
| `PAYMENT_PENDING` | Keep the table occupied; show payment reconciliation/retry status. Never release the table from a client timeout. |
| `PAYMENT_REVIEW_REQUIRED` | Keep the table occupied and direct the owner to payment review. Do not create a replacement session. |
| `SESSION_CHECKOUT_PENDING` | Refetch the bill and continue confirm/cancel/paid-close flow. Do not use `close-empty`. |
| `SESSION_ALREADY_CLOSED` | Refetch the table list, discard the stale snapshot, and show **Mở phiên** only after the server reports no live session. |
| `SESSION_STATE_CHANGED` | Refetch the table/bill and retry only with the current version and a new command decision. |
| `INVALID_STATE_TRANSITION` | Refetch and route to the existing paid-close or settlement path; never bypass the state machine. |

No error path may automatically release the table or open a new session. Confirmation copy is a UI concern: the browser check should assert the table identity, server result, and refreshed state rather than match an obsolete hardcoded sentence.

## FIX02 revenue finding

The `25467` report was caused by a shared test fixture querying an unfiltered day that contained both a 24690 dine-in settlement and a 777 takeaway payment. The production RPC is correct. The regression now scopes the assertion to `takeaway`; no UI change is needed for this finding.

## Backend bugs or changes for Gemini

No new backend bug was found in FIX02. Codex changes are limited to integration-test evidence: the revenue channel-isolation assertion and historical-order/payment-review lifecycle cases. FIX01's owner-only close-empty route, server-side rechecks, idempotency, audit/outbox behavior, and new-session/PIN path remain unchanged. The linked Supabase migration inspection is a release blocker: remote history is missing `20261028000100`; do not claim hosted readiness until migration parity is reconciled by the release owner.
