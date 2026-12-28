# API Reference

Complete catalog of the **72 App Router API route handlers** under `src/app/api/`, verified directly against the current source files.

## Conventions

- **Response envelope:** Most `public`, `owner`, `kitchen`, and `admin` endpoints return JSON `{ "data": <T>, "error": null }` on success and `{ "data": null, "error": { "code": "...", "message": "...", "details"?: ... } }` on failure, with `Cache-Control: private, no-store`, `Pragma: no-cache`, `Referrer-Policy: no-referrer`, and `X-Content-Type-Options: nosniff`.
- **Exceptions:** `GET /api/health` returns `{"status":"ok"}`; `/api/webhooks/payments/[provider]` returns `{"code":"00","desc":"success"}`; `/api/pwa/q/[code]` returns a PWA manifest JSON payload.
- **CSRF / Origin guard:** Mutating endpoints validate `Origin` against `APP_ORIGIN` (or the request URL origin) and reject `Sec-Fetch-Site: cross-site`.
- **Auth boundaries:**
  - **Public / Guest:** Opaque `HttpOnly`, `SameSite=Lax` cookie (`__Host-qr_guest` in production) + scoped DB grants.
  - **Owner:** Supabase Auth session verified against `owner_members` for the active `store_id`.
  - **Kitchen (KDS):** Dedicated KDS session/authorization bound to the store.
  - **Platform Admin:** Supabase Auth session verified against active platform admin grants.
  - **Internal / Cron:** Bearer secret headers (`CRON_SECRET`, `PAYMENT_RECONCILE_SECRET`, or `WEB_PUSH_DISPATCH_SECRET`).

---

## Health, PWA & Webhooks

| Methods | Path | Auth | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Liveness check (`{"status":"ok"}`); does not query Supabase |
| `GET` | `/api/pwa/q/[code]` | Public | Dynamic Web App Manifest scoped to a QR entry URL |
| `GET`, `POST` | `/api/webhooks/payments/[provider]` | Provider signature | Implements `payos`; `GET` and empty confirm probe ack reachability; real `POST` verifies HMAC signature and inserts into durable inbox |

## Public / Customer Endpoints (`/api/public`)

| Methods | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/public/qr/[code]` | Resolve table or takeaway QR code and store entry metadata |
| `GET` | `/api/public/menu` | Load public menu projection (categories, items, variants, options) |
| `POST` | `/api/public/table-sessions/verify` | Verify 6-digit table PIN and grant guest access |
| `POST` | `/api/public/table-sessions/authorize` | Authorize `QR_QUICK` / `QR_QUICK_WITH_LOCATION` table entry |
| `GET` | `/api/public/table-sessions/current/bill` | Read current open table session bill snapshot |
| `GET` | `/api/public/table-sessions/bill` | Compatibility alias of `/api/public/table-sessions/current/bill` |
| `GET` | `/api/public/table-sessions/current/orders` | List orders placed in the current guest table session |
| `GET` | `/api/public/table-sessions/[id]/receipt` | Read immutable closed-session receipt via scoped grant |
| `POST` | `/api/public/orders` | Submit dine-in or takeaway order (server computes VND totals) |
| `GET` | `/api/public/orders/[id]` | Track a scoped guest order |
| `POST` | `/api/public/orders/[id]/request-cash-payment` | Request cash payment at counter for a takeaway order |
| `GET` | `/api/public/payments/[id]` | Read scoped payment intent status & VietQR instructions |
| `POST` | `/api/public/payments/[id]/renew` | Renew an expired takeaway payment link |
| `POST` | `/api/public/payments/[id]/sync-cancel` | Synchronize unpaid payment cancellation with payOS |

## Owner Endpoints (`/api/owner`)

### Auth, Realtime & Queue

| Methods | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/owner/auth/refresh` | Refresh owner auth session |
| `POST` | `/api/owner/realtime/authorization` | Issue short-lived authorization for private owner Realtime channel |
| `POST` | `/api/owner/queue/claim-next` | Atomically claim the next FIFO order for preparation |

### Orders & Reports

| Methods | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/owner/orders` | List orders with cursor pagination (`P02`) |
| `POST` | `/api/owner/orders/sync` | Fetch incremental order window deltas |
| `POST` | `/api/owner/orders/[id]/ready` | Mark order ready |
| `POST` | `/api/owner/orders/[id]/complete` | Mark order completed |
| `POST` | `/api/owner/orders/[id]/serve-items` | Mark station/items served |
| `POST` | `/api/owner/orders/[id]/cancel` | Cancel eligible dine-in order with expected version and reason (`C01`) |
| `POST` | `/api/owner/orders/[id]/confirm-cash-payment` | Confirm cash received at counter for takeaway order |
| `GET` | `/api/owner/reports/daily-revenue` | Daily revenue report (`Asia/Ho_Chi_Minh`) with reconciliation |
| `GET` | `/api/owner/takeaway/cash-orders` | List takeaway cash orders |
| `POST` | `/api/owner/takeaway/cash-orders/quote` | Quote takeaway cash order totals |
| `GET` | `/api/owner/takeaway/cash-orders/reconciliation` | Takeaway cash reconciliation summary |

### Tables, Sessions & QR Codes

| Methods | Path | Purpose |
| --- | --- | --- |
| `GET`, `POST` | `/api/owner/tables` | List or create dining tables |
| `PATCH`, `DELETE` | `/api/owner/tables/[id]` | Update or archive dining table |
| `POST` | `/api/owner/tables/[id]/sessions` | Open a new table session |
| `GET` | `/api/owner/table-sessions/[id]/bill` | Get authoritative table session bill snapshot |
| `POST` | `/api/owner/table-sessions/[id]/orders` | Place an owner-assisted dine-in order on an active session |
| `POST` | `/api/owner/table-sessions/[id]/pin/reveal` | Reveal current 6-digit table PIN |
| `POST` | `/api/owner/table-sessions/[id]/pin/rotate` | Rotate 6-digit table PIN |
| `POST` | `/api/owner/table-sessions/[id]/close-empty` | Close an empty table session |
| `POST` | `/api/owner/table-sessions/[id]/settle` | Settle and close a table session |
| `GET` | `/api/owner/table-sessions/[id]/receipt` | Fetch settled session receipt |
| `GET`, `POST` | `/api/owner/qr-codes` | List or create QR codes |
| `POST` | `/api/owner/qr-codes/[id]/rotate` | Rotate a QR code's public identifier |

### Menu & Images

| Methods | Path | Purpose |
| --- | --- | --- |
| `GET`, `POST` | `/api/owner/menu` | List or create menu items |
| `PATCH`, `DELETE` | `/api/owner/menu/[id]` | Update or archive menu item |
| `GET`, `POST` | `/api/owner/menu/categories` | List or create menu categories |
| `PATCH`, `DELETE` | `/api/owner/menu/categories/[id]` | Update or archive menu category |
| `POST` | `/api/owner/menu/upload` | Validate, normalize (WebP), and upload menu image |

### Settings & Web Push

| Methods | Path | Purpose |
| --- | --- | --- |
| `GET`, `PATCH` | `/api/owner/settings/ordering` | Read or update store/channel admission settings |
| `GET`, `PATCH` | `/api/owner/settings/store-profile` | Read or update branding, kitchen stations, and store profile |
| `POST` | `/api/owner/settings/store-profile/logo` | Upload store logo (rate-limited, normalized WebP) |
| `GET`, `PATCH` | `/api/owner/settings/bank-transfer` | Read or update self-issued VietQR bank transfer settings |
| `GET` | `/api/owner/settings/payos-status` | Read per-store payOS configuration status (no secrets returned) |
| `GET` | `/api/owner/push/config` | Read public VAPID config and Web Push enablement state |
| `GET` | `/api/owner/push/subscriptions/me` | Read current browser device subscription state |
| `POST`, `DELETE` | `/api/owner/push/subscriptions` | Register or remove current device push subscription |
| `PATCH` | `/api/owner/push/preferences` | Update notification event preferences |
| `POST` | `/api/owner/push/test` | Enqueue a rate-limited test push notification |

## Kitchen Display Endpoints (`/api/kitchen`)

| Methods | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/kitchen/auth` | Authenticate kitchen display device |
| `POST` | `/api/kitchen/realtime/authorization` | Issue authorization for private kitchen Realtime channel |
| `GET` | `/api/kitchen/snapshot` | Fetch authoritative preparing/ready queue snapshot |

## Platform Admin Endpoints (`/api/admin`)

| Methods | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/admin/auth/refresh` | Refresh platform admin session |
| `GET`, `POST` | `/api/admin/stores` | List overview stats/stores or create a new store |
| `PATCH` | `/api/admin/stores/[id]` | Update store metadata, status (`active`/`suspended`), or config |
| `POST` | `/api/admin/stores/[id]/owner` | Assign or provision store owner account |
| `POST`, `PATCH` | `/api/admin/stores/[id]/kds` | Provision or update store KDS account |
| `PUT`, `DELETE` | `/api/admin/stores/[id]/payos` | Save (encrypted) or remove per-store payOS credentials |
| `POST` | `/api/admin/stores/[id]/seed` | Seed store menu/tables from preset |

## Internal & Scheduled Endpoints (`/api/internal`)

| Methods | Path | Auth Secret | Purpose |
| --- | --- | --- | --- |
| `GET`, `POST` | `/api/internal/menu-images/cleanup` | `GET`: `CRON_SECRET` · `POST`: `PAYMENT_RECONCILE_SECRET` | Delete orphaned menu images and store logos |
| `GET`, `POST` | `/api/internal/payments/reconcile` | `GET`: `CRON_SECRET` · `POST`: `PAYMENT_RECONCILE_SECRET` | Reconcile pending/uncertain payOS payments and flush outbox |
| `POST` | `/api/internal/push/dispatch` | `WEB_PUSH_DISPATCH_SECRET` | Claim and send pending Web Push delivery batch |
| `GET` | `/api/internal/push/health` | `WEB_PUSH_DISPATCH_SECRET` | Report push queue backlog age and dead-letter count |
