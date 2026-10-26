# TET QR QUICK + EXCLUSIVE I02 — backend contract

2026-10-26 Asia/Saigon. Codex owns server/API/DB/contracts/adapters; Gemini owns presentation. Implemented and tested locally; exact verification and remaining gates are recorded in the I02 QA reports. Migration chain includes `20261026000300_qr_quick_exclusive_i02.sql` and the forward ACL correction `20261026000400_i02_location_constraint_acl.sql`. No production change is authorized by this document.

## Baseline and decisions

Source has I01 atomic first-order ownership, scoped HttpOnly guest cookie, recovery, P6 admission and P5 receipt. Ops Mode migrations/handoff are absent. Extend the existing `stores` settings and `table_sessions` model; do not introduce another claim/principal. Existing/legacy sessions default to `PIN_REQUIRED`. Owner policy changes apply to **new sessions only**. Emergency `acceptDineIn:false` immediately stops orders/quick authorization in all current sessions and preserves checkout/history. No environment PIN or mode override exists.

I02 changes payment semantics: `confirm_received` records paid while the session remains `checkout_pending`; an explicit authenticated `close` releases the table and mints the existing read-only receipt proof. Gemini must add that action. Never treat paid as vacant.

## Endpoints and DTOs

All responses use `{data,error}` and private/no-store. Mutations require exact Origin and JSON. Credentials are only server cookies, never response tokens/localStorage/query parameters.

| Method/path | Request / response data | HTTP |
|---|---|---|
| GET `/api/owner/settings/ordering` | Existing fields plus `tableEntryMode`, `locationPolicy`, `policyAppliesTo:'new_sessions'` | 200 |
| PATCH same | Existing `{requestId,expectedVersion,acceptingOrders?,acceptDineIn?,acceptTakeaway?}` plus `tableEntryMode?:'PIN_REQUIRED'|'QR_QUICK'|'QR_QUICK_WITH_LOCATION'`, `locationPolicy?:{latitude,longitude,radiusMeters,maxAccuracyMeters}|null`, `acknowledgeRemoteQrRisk?:true`, `reason?:string` (5–500 trimmed characters). Mode/location changes require reason; entering either Quick mode requires acknowledgement; GPS mode requires valid location policy. Returns persisted full settings. | 200 |
| GET `/api/public/qr/:code` | Existing QRResolution plus access fields below. Quick resolves issue attempt-only grants; no claim. GPS mode requires authorize POST for a fresh browser. | 200 |
| POST `/api/public/table-sessions/authorize` | `{qrCode,location?:{latitude,longitude,accuracyMeters}}`; QR_QUICK needs no location; GPS requires accurate coordinates within configured radius. Returns QRResolution. PIN mode returns SESSION_REQUIRED. | 200 |
| POST `/api/public/table-sessions/verify` | Existing `{qrCode,sessionCode}`; PIN verification never overrides ownership | 200 |
| GET `/api/public/menu?qrCode=…` | Existing MenuV1View; table menu is public to QR visitors in all modes, including other-holder/closed sessions. It contains no private order data. | 200/304 |
| POST `/api/public/orders` | Existing CreateOrderV1Input (`qrCode,clientRequestId,menuRevision,items,note`, server price). Only commit of first valid order claims; same holder can add rounds. | 201 |
| GET `/api/public/orders/:id` | Holder-only existing order; unrelated browser receives ORDER_NOT_FOUND | 200 |
| GET `/api/public/table-sessions/current/bill?qrCode=…&sessionId=…` | Holder-only live bill; independent scoped receipt proof after close | 200 |
| GET `/api/public/table-sessions/:id/receipt` | Existing receipt proof/TTL policy (default 48h, bounded by browser expiry), minted on close | 200 |
| POST `/api/owner/tables/:id/sessions` | Existing `{requestId}`; new session snapshots current store policy | 201 |
| POST `/api/owner/table-sessions/:id/settle` | Existing begin_checkout/cancel_checkout/confirm_received commands. New `{action:'close',requestId,expectedVersion,confirm:true}` requires successful settlement and checkout_pending. Returns SessionSettlementResult. | 200 |
| POST `/api/public/table-sessions/recovery` | `{qrCode}` after valid entry grant → `{challenge,expiresAt}` (case-sensitive 43-character pairing selector, max 5min) | 201 |
| POST `/api/owner/table-sessions/:id/recover` | Existing `{challenge,requestId,expectedVersion,reason,confirm:true}`; store-bound owner; atomic revoke/transfer/audit | 200 |

Location is assistance, not proof of presence. Browser coordinates can be spoofed. Do not claim QR Quick blocks remote abuse. Location config limits: lat ±90, lon ±180, radius 10–1000m, max accuracy 1–200m. Mode/location change audit stores actor/store/old/new/time/reason/acknowledgement.

## Access fields / matrix

Table resolutions add `effectiveTableEntryMode`, `entryAuthorized`, `canAttemptFirstOrder`, `canPlaceOrder`, `canReadOwnOrders`, `isSessionHolder`, and existing `orderingAccess`. No `verified:true` or PIN-equivalent claim. `requiresSessionCode` is true only when the pinned mode requires PIN and entry is absent. A null session is allowed with requiresSessionCode:false for public Quick visitors. Session id is returned only for a live valid entry grant eligible to attempt or the holder; another holder's private data is never returned.

| Mode | UNCLAIMED | CLAIMED_BY_ME | TABLE_IN_USE | CHECKOUT_PENDING | CLOSED |
|---|---|---|---|---|---|
| PIN_REQUIRED | PIN → attempt | cookie → add/read | menu only; PIN cannot steal | no new orders; holder bill | menu; old scoped receipt only |
| QR_QUICK | resolve/authorize → attempt, zero PIN | cookie → add/read | menu only | no new orders; holder bill | menu; old scoped receipt only |
| QR_QUICK_WITH_LOCATION | menu → location POST → attempt | cookie → add/read; no repeated GPS | menu only | no new orders; holder bill | menu; old scoped receipt only |

Before first order: canReadOwnOrders=false, isSessionHolder=false. canAttemptFirstOrder=true only with live entry grant, OPEN, unclaimed and admission ON. canPlaceOrder additionally permits current holder, but is always advisory. Holder read permission survives admission pause/checkout until close; receipt reads then use separate proof. No guest subscription to owner broadcast is allowed; use existing authorized polling/invalidation/backoff.

## Errors, races and retries

Existing machine codes retained: INVALID_QR 404 (rotated/inactive/wrong table), SESSION_REQUIRED 403 (PIN/location needed), SESSION_EXPIRED 410 (no open/expired session), GUEST_GRANT_EXPIRED 410, TABLE_IN_USE 409, SESSION_CHECKOUT_PENDING 409, STORE_NOT_ACCEPTING_ORDERS 409, RATE_LIMITED 429 + Retry-After, INVALID_SESSION_CODE 422, ORDER_NOT_FOUND 404, RECEIPT_ACCESS_DENIED 403 / RECEIPT_EXPIRED 410, BILL_CHANGED 409, INVALID_STATE_TRANSITION 409 (including stale owner version), DUPLICATE_REQUEST_CONFLICT 409, VALIDATION_ERROR 400, FORBIDDEN 403, UNAUTHORIZED 401. New LOCATION_REQUIRED / LOCATION_OUTSIDE_ALLOWED_AREA / LOCATION_ACCURACY_INSUFFICIENT use 422; location details are never echoed or logged.

One first-order winner across browsers; loser has no order/ticket/outbox/claim. Same browser + key + payload replays same order, including uncertain commit outcome. Other principal cannot replay the result. Preserve full command/key after network/5xx; do not automatically make a new intent/cookie. Checkout and order use existing store→table→session locks; accepted orders are included or checkout rejects stale bill. Paid session remains unavailable until explicit close. New session receives a new policy/grant; old grants cannot carry over.

UI integration gate: do not synthesize authorize/claim/payment/close success. If fields/guard are unavailable, keep PIN flow and disable mode controls; display unavailable state on API failure. Owner UI must explain new-session policy timing and emergency dine-in pause. Do not uppercase/truncate recovery selector; await mutation and require reason/confirmation. Core Quick/paid-close presentation is present and local browser cases pass; GPS authorization UI and full owner mode-form interaction still require dedicated browser validation.
