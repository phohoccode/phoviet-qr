# Web Push P01 API contract

contract_version: **P01-v1**. **CONTRACT LOCKED**, 2026-10-30. Backend audit: `docs/reports/WEB_PUSH_P01_CODEX_AUDIT.md`. Changes require an explicit versioned note here and notification to the UI integrator; no silent contract changes.

All owner routes use existing Supabase HttpOnly auth cookies, remotely verified owner identity, store membership and an active Auth session. Mutations require exact Origin and `Content-Type: application/json`. No query parameters. Responses use `{data:...,error:null}` or `{data:null,error:{code,message,details?}}`, private/no-store. Never send ownerId/storeId/deviceId/recipient/amount/content from the client. Maximum JSON body 4096 bytes.

## Endpoints

| Method and route | Input | Success data |
|---|---|---|
| GET `/api/owner/push/config` | none | `{enabled,publicKey,keyId,serviceWorkerUrl:"/sw.js",scope:"/",eventTypes:["dine_in_order","takeaway_paid","cash_requested","payment_review","kitchen_ready","test"],supportedPolicy:{secureContextRequired:true,iosHomeScreenRequired:true,minIosVersion:"16.4",deliveryGuaranteed:false}}` |
| GET `/api/owner/push/subscriptions/me` | none | current-device state below; never endpoints/keys/list of other devices |
| POST `/api/owner/push/subscriptions` | `{subscription:{endpoint,expirationTime:null,keys:{p256dh,auth}}}`; expirationTime may be null or future milliseconds | current-device state; idempotent upsert; server sets opaque HttpOnly `pv_owner_push_device` cookie, SameSite=Lax, Secure in production, Path=/, 30-day max-age |
| DELETE `/api/owner/push/subscriptions` | `{}` | `{removed:true}`; current cookie device only, idempotent; clears cookie |
| PATCH `/api/owner/push/preferences` | one or more of `{orders:true,cashRequests:true,paymentAlerts:true,kitchenUpdates:false}` | current-device state; requires registered current device |
| POST `/api/owner/push/test` | `{requestId:"<uuid>"}` | `{queued:true,eventId:"<uuid>"}`; async delivery only to caller's current device; retry same UUID is safe |

Config publicKey is null when disabled/unconfigured; VAPID private and encryption keys never leave server. Defaults per device are orders/cashRequests/paymentAlerts true and kitchenUpdates false. Quotas: 10 active devices per owner, 100 per store. Mutations and tests have DB rate limits (test 3/minute). Accepted push provider families: FCM (`fcm.googleapis.com`), Mozilla (`updates.push.services.mozilla.com`), Apple (`*.push.apple.com`, plus root host), Microsoft WNS (`*.notify.windows.com`); unsupported hosts yield SUBSCRIPTION_INVALID. HTTPS only, no credentials, fragment, non-default port or internal IP/DNS resolution.

Current-device state:

```json
{"data":{"status":"active","preferences":{"orders":true,"cashRequests":true,"paymentAlerts":true,"kitchenUpdates":false},"lastVerifiedAt":"2026-10-30T00:00:00Z","lastSuccessAt":null,"lastFailureAt":null,"lastError":null,"keyId":"v1"},"error":null}
```

Server statuses: `unregistered | active | revoked | expired | resubscribe_required`. Invalid/missing current-device cookie returns unregistered, without disclosing another account. Removed device remains unavailable for dispatch. lastSuccessAt means **provider accepted**, never seen/read. lastError is a fixed safe enum, no provider body or endpoint. Registration updates lastVerifiedAt; associations expire after 30 days without verification or earlier subscription/Auth expiry. Logout revokes the current Supabase session; dispatcher checks session existence on every send, independently of whether the UI managed browser unsubscribe. Membership revoke, ban/deletion also blocks sends. Never remove other devices on logout. Browser unsubscribe is still required by UI on explicit disable/logout where possible.

Errors: `UNAUTHORIZED` 401, `FORBIDDEN` 403, `VALIDATION_ERROR` 400, `SUBSCRIPTION_INVALID` 400, `PUSH_DISABLED` 503, `SUBSCRIPTION_REQUIRED` 409, `SUBSCRIPTION_CONFLICT` 409, `DEVICE_LIMIT_REACHED` 409, `RESUBSCRIBE_REQUIRED` 409, `RATE_LIMITED` 429 with Retry-After, `INTERNAL_ERROR` 500. Browser `unsupported`, `needs_install`, `default`, `denied`, `subscribing`, `error` are client states, not fake server permission assertions. Browser permission denied does not call POST; show actionable UI without repeated prompts.

## Client lifecycle (Gemini)

1. Feature-detect secure context, serviceWorker, PushManager, Notification and standalone display; iOS/iPadOS 16.4+ requires Home Screen web app. Do not claim ordinary iPhone Safari tabs support push. Fetch config and current device state; no automatic permission request.
2. From explicit user click, register `/sw.js` with scope `/` and updateViaCache `none`, await ready, request permission, then subscribe with userVisibleOnly true and the supplied publicKey. POST `subscription.toJSON()`. If server fails, display error/retry without claiming active server association.
3. Reconcile permission/subscription/current-device state on login, reload/visibility change. Re-POST current subscription to verify the association; never resurrect after explicit disable. If VAPID keyId/publicKey changed, unsubscribe the old browser subscription and resubscribe only through the user's action. Server reports resubscribe_required and skips old keys.
4. Explicit disable calls DELETE while authenticated and browser `unsubscribe()`; retry failed server removal. Logout already invalidates the session at server; UI also deletes/unsubscribes current device where possible. No other-device listing or global disable API.
5. Test uses a stable requestId per click and is queued asynchronously; queued/HTTP 201 from provider does not prove OS display. Foreground controls can use stable eventId/tag; do not assume reliable foreground detection. Badge/Focus/DND are OS-dependent; no custom MP3/TTS while closed.

## Service Worker payload and events

```json
{"v":1,"eventId":"<uuid>","type":"cash_requested","title":"Phở Việt · Chờ thu tiền","body":"Có đơn Mang đi chờ thu tiền mặt tại quầy.","tag":"phoviet:<eventId>","url":"/dashboard?tab=orders","timestamp":"2026-10-30T00:00:00Z"}
```

SW owner: Codex. Root scope, one worker, no fetch/cache handler and no background audio. Defensive parsing ignores untrusted title/body/URL and renders fixed copy for supported types. Malformed input shows a generic dashboard notification. Exact target allowlist: `/dashboard` and `/dashboard?tab=orders`; notificationclick focuses/navigates an existing same-origin dashboard or opens the allowlisted target; page auth protects access. Stable tag, renotify false and eventId coordinate retries. Clients may receive `{type:"PHOVIET_PUSH",eventId,notificationType,tag}` via postMessage; treat it as an invalidation hint and re-fetch authorized state, never a paid assertion. No permission prompt in SW. Subscription change requires foreground resubscription, not a secret-bearing background fetch.

Canonical policy: committed dine-in `order.accepted` once per new order/round; verified bank `order.accepted` once (not payment.updated too); B02 version-matched cash request produces **waiting for collection**, never paid/FIFO. Cash owner confirmation excluded from new-order pushes on all devices by default. Confirmed payment exception/review produces generic reconciliation alert. Kitchen ready only with separate kitchenUpdates preference. Realtime/voice remain independent. B02 is present at baseline, no guessed enum or legacy creator dependency.

Outbox source is the existing committed DB outbox. Channel delivery records have unique event/subscription, distributed lease and bounded retries. No historical replay before installation/subscription, notifications expire after 1 hour. Dispatcher rechecks current eligibility to avoid stale cash-request copy after settlement. Worker cannot change order/payment/FIFO. Failures never remove an order from dashboard.

## Infrastructure/ownership handoff

Codex: `src/server/push/**`, `src/lib/validations/push.ts`, `src/types/contracts/push.ts`, push API routes, `public/sw.js`, migration, deployment worker/overlay, header and manifest infrastructure, tests/reports. Gemini: React owner UI/hooks, registration, install/permission UX, foreground dedupe and browser/manual acceptance. Read exported contract types without editing backend schemas. No JSX/CSS changes by Codex.

Operator-only: POST `/api/internal/push/dispatch` and GET `/api/internal/push/health`, Bearer `WEB_PUSH_DISPATCH_SECRET`, no query/body overrides. Dedicated companion worker invokes dispatch periodically, shared DB leases prevent overlap. Disabled by default until keys/migration/staging acceptance. Manual matrix includes Chrome/Edge Windows, Android Chrome and real iOS Home Screen (closed/hidden/visible, offline recovery, permissions, reinstall, Focus/DND and login click). These are not proven by mocked transport tests.

P01-v1 clarification, 2026-10-30 (no endpoint/schema change): Auth account deletion cascades that account's transport subscriptions/deliveries; it never removes another account's devices or business records. Worker monitors delivery backlog (>300 seconds causes unhealthy status and a fixed alert log); external operator alert routing still requires staging verification. See `docs/reports/WEB_PUSH_P01_RELEASE_GATE.md` for unresolved UI/browser acceptance. Contract remains locked.

P01-v1 additive config diagnostics, 2026-10-30: authenticated GET `/api/owner/push/config` additionally returns nullable `configurationIssue` and `configurationMessage`. Existing HTTP 200/`enabled`/`publicKey` behavior is unchanged. Issues are `DISABLED`, `VAPID_KEY_INVALID`, `VAPID_KEY_MISMATCH`, `VAPID_KEY_ID_INVALID` or `VAPID_SUBJECT_INVALID`; messages are fixed copy with variable names only, never actual env values. Both fields are null when valid. The HTTP adapter passes the message through the existing `isBlockedNotice` feedback path. React components/hooks are unchanged. `VAPID_SUBJECT` must include `mailto:` for an email contact or use an HTTPS URL; a bare email is invalid. This is an additive integration change for Gemini, not a new endpoint or a relaxation of validation.

Local operator clarification: `npm run dev` starts the HTTP app and, when `WEB_PUSH_ENABLED=true`, the local dispatcher after the app is ready. A manually started local worker is left running; the launcher stops only its own child worker. When running `next dev` directly, `npm run push:worker:dev` remains available in a second terminal. A successful `/test` response only queues a job; it cannot replace this worker. Production continues to use the separately enabled Compose companion with injected env, not the local launcher.
