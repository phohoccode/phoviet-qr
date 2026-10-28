# TABLE SESSION LIFECYCLE FIX01 — API handoff for Gemini

All routes below are owner-authenticated, same-origin checked, `no-store`, and scoped to the authenticated owner's store. The server is authoritative; `canCloseEmpty` and `isExpired` are presentation hints and must never be used as authorization.

## Current-state list

`GET /api/owner/tables` continues to return the existing table list. For a live `session`, the additive optional `sessionLifecycle` object contains:

```json
{
  "sessionStatus": "open",
  "expiresAt": "2026-10-28T08:38:00Z",
  "isExpired": true,
  "orderCount": 0,
  "outstandingOrderCount": 0,
  "paymentStatus": "unpaid",
  "hasPaymentIntent": false,
  "hasSuccessfulSettlement": false,
  "canCloseEmpty": true,
  "canClosePaid": false,
  "canOpenNew": false,
  "blockedReason": "expired",
  "version": 1
}
```

`sessionLifecycle` is omitted/null when there is no live session. A closed row is intentionally not a live table row; after refetch, the table is eligible for the existing `Mở phiên` command.

## Close empty/expired

`POST /api/owner/table-sessions/{sessionId}/close-empty`

Request:

```json
{
  "requestId": "uuid",
  "expectedVersion": 1,
  "reason": "empty",
  "confirm": true
}
```

`reason: "expired"` is accepted only when the server observes `code_expires_at <= clock_timestamp()`. The response is a private, sanitized `SessionLifecycleResult`:

```json
{
  "data": {
    "action": "close_empty",
    "table": { "id": "uuid", "label": "Bàn 05" },
    "session": { "id": "uuid", "status": "closed", "closedAt": "2026-10-28T09:00:00Z", "orderCount": 0, "totalVnd": 0, "paymentStatus": "unpaid", "version": 2, "openedAt": "2026-10-27T09:00:00Z", "pinState": "expired" },
    "closedAt": "2026-10-28T09:00:00Z"
  },
  "error": null
}
```

The same request ID and identical payload replays the same result. A different request against a row already closed elsewhere returns `409 SESSION_ALREADY_CLOSED` with `details.currentStatus`, `details.currentVersion`, and `details.tableSessionId`; the client must refetch and discard the stale snapshot. A version mismatch returns `409 SESSION_STATE_CHANGED` with the same safe state details.

## Domain errors

| HTTP/code | Meaning | Client action |
|---|---|---|
| 409 `SESSION_HAS_ORDERS` | Any order/ticket remains, including history that makes the session non-empty | Keep the session; use bill/settlement flow. `details.count` is safe to display. |
| 409 `PAYMENT_PENDING` | A payment intent is still pending | Keep the session and reconcile payment. |
| 409 `PAYMENT_REVIEW_REQUIRED` | Financial evidence needs review | Keep the session; do not open a new one. |
| 409 `SESSION_CHECKOUT_PENDING` | Existing checkout is in progress | Use existing confirm/cancel/paid-close flow. |
| 409 `INVALID_STATE_TRANSITION` | Successful settlement/receipt or another guarded lifecycle state exists | Refetch and use the existing paid close path. |
| 409 `SESSION_ALREADY_CLOSED` | Another owner tab/device closed it | Refetch; never replay a stale close/open action. |
| 409 `SESSION_STATE_CHANGED` | Expected version is stale | Refetch before any new command. |

## Existing paths retained

- `POST /api/owner/tables/{tableId}/sessions` opens a new session and issues a new six-digit PIN. It is still protected by the live-session unique index.
- `POST /api/owner/table-sessions/{sessionId}/pin/reveal` reveals only the current PIN; it does not extend TTL.
- `POST /api/owner/table-sessions/{sessionId}/pin/rotate` rotates only the credential; it does not extend TTL.
- `POST /api/owner/table-sessions/{sessionId}/settle` with `action: "close"` remains the paid close command.

No UI component change is required by the Codex backend handoff. Gemini may add an action using the typed adapter `closeEmptyOwnerSession` and must refetch the table list after success or any stale-state error.
