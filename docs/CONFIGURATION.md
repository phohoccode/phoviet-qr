# Configuration Reference

All environment variables are templated in [`.env.example`](../.env.example). **Never commit real credentials** or place secrets in `NEXT_PUBLIC_*` variables or `cloudflare.config.ts`.

## Generating Safe Cryptographic Values

Example commands (run locally; do not paste output into issues or PRs):

```bash
# 32-byte base64 key for AES-256-GCM / HMAC keyrings
node -e "console.log(JSON.stringify({ v1: require('node:crypto').randomBytes(32).toString('base64') }))"

# 32-byte hex secret for CRON_SECRET / PAYMENT_RECONCILE_SECRET / WEB_PUSH_DISPATCH_SECRET
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

## 1. Supabase

| Variable | Scope | Required | Description |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public (build + runtime) | Yes | HTTPS Supabase project URL (or `http://127.0.0.1:15421` locally) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public (build + runtime) | Yes | `sb_publishable_...` or legacy `anon` JWT (service-role keys are rejected by validation) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server secret | Yes | Privileged server-only key for RPCs, admin actions, and bootstrap |

## 2. Startup Account Bootstrap (Node.js / Docker)

Used by `scripts/bootstrap-startup.mjs` and standalone `bootstrap:*` scripts. Keep disabled unless provisioning.

| Variable | Default | Description |
| --- | --- | --- |
| `OWNER_BOOTSTRAP_ENABLED` | `false` | Enable owner account provisioning |
| `OWNER_BOOTSTRAP_EMAIL` / `OWNER_BOOTSTRAP_PASSWORD` | — | Initial owner credentials |
| `OWNER_BOOTSTRAP_STORE_ID` / `OWNER_BOOTSTRAP_STORE_NAME` | UUID / `Phở Việt` | Target store ID and name |
| `KDS_BOOTSTRAP_ENABLED` | `false` | Enable Kitchen Display account provisioning |
| `KDS_BOOTSTRAP_EMAIL` / `KDS_BOOTSTRAP_PASSWORD` | — | Initial KDS credentials |
| `KDS_BOOTSTRAP_STORE_ID` | Owner store ID | Optional override store ID |
| `KDS_BOOTSTRAP_TTL_DAYS` | `30` | KDS bootstrap session/token TTL in days |
| `PLATFORM_ADMIN_BOOTSTRAP_ENABLED` | `false` | Enable `/admin` super-admin provisioning (`npm run bootstrap:admin`) |
| `PLATFORM_ADMIN_BOOTSTRAP_EMAIL` / `PLATFORM_ADMIN_BOOTSTRAP_PASSWORD` | — | Initial platform admin credentials |
| `PLATFORM_ADMIN_BOOTSTRAP_LABEL` | `Platform Owner` | Display label in `/admin` |

## 3. Cryptographic Keyrings (Server-only)

Keyrings use JSON maps of `<keyId>` to canonical 32-byte base64 strings, e.g. `{"v1":"<32-byte-base64>"}`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `TABLE_SESSION_ENCRYPTION_KEYS` | — | AES-256-GCM keyring for table session codes |
| `TABLE_SESSION_ACTIVE_KEY_ID` | `v1` | Active key ID for session encryption |
| `TABLE_PIN_HMAC_KEYS` | — | HMAC-SHA256 pepper keyring for 6-digit table PIN verifiers |
| `TABLE_PIN_ACTIVE_HMAC_KEY_ID` | `v1` | Active key ID for PIN HMAC |
| `PICKUP_ENCRYPTION_KEYS` | — | AES-256-GCM keyring for takeaway pickup data |
| `PICKUP_ACTIVE_ENCRYPTION_KEY_ID` | `v1` | Active key ID for pickup encryption |
| `PICKUP_HMAC_KEYS` | — | HMAC keyring for takeaway pickup verification |
| `PICKUP_ACTIVE_HMAC_KEY_ID` | `v1` | Active key ID for pickup HMAC |
| `PAYMENT_CREDENTIALS_ENCRYPTION_KEYS` | Derived from `TABLE_SESSION_ENCRYPTION_KEYS` | Optional dedicated AES-256-GCM keyring for per-store payOS secrets in `/admin` |
| `PAYMENT_CREDENTIALS_ACTIVE_KEY_ID` | `v1` | Active key ID for per-store payOS vault |

## 4. Canonical Origins, Proxy & Security Headers

| Variable | Scope | Default | Description |
| --- | --- | --- | --- |
| `APP_ORIGIN` | Server | Request URL origin | Exact origin checked by `checkOrigin` on mutations |
| `APP_BASE_URL` | Build + Server | `http://localhost:3000` | Metadata base URL and HSTS canonical host gate |
| `TRUST_PROXY_IP` | Server | `false` | Trust `x-forwarded-for` (Cloudflare Workers automatically reads `cf-connecting-ip`) |
| `SECURITY_CSP_ENFORCE` | Build / Runtime | `false` | `false` emits `Content-Security-Policy-Report-Only`; `true` enforces CSP |
| `SECURITY_DEPLOYMENT_ENV` | Build / Runtime | `local` | Must be `production` to allow HSTS |
| `SECURITY_HSTS_ENABLED` | Build / Runtime | `false` | Emit `Strict-Transport-Security: max-age=86400` on verified HTTPS production host |

> Note: Next.js evaluates `next.config.ts` headers at build time; pass security header variables during `next build` / Docker builds.

## 5. Payments (payOS / VietQR) & Scheduled Jobs

| Variable | Description |
| --- | --- |
| `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY` | payOS API credentials (per-store DB records configured in `/admin` take precedence) |
| `PAYOS_STORE_ID` | Store UUID associated with primary env payOS config |
| `PAYOS_ACCOUNT_NUMBER` | Numeric receiving bank account number |
| `PAYOS_STORE_CONFIGS_JSON` | Optional JSON array fallback for multi-store payOS configs |
| `PAYMENT_RETURN_ORIGIN` | HTTPS origin used for payOS `returnUrl` and `cancelUrl` |
| `PAYMENT_RECONCILE_SECRET` | Bearer secret for `POST /api/internal/payments/reconcile` and `POST /api/internal/menu-images/cleanup` |
| `CRON_SECRET` | Bearer secret for `GET` cron routes (`/api/internal/payments/reconcile`, `/api/internal/menu-images/cleanup`) |

## 6. Feature Flags

| Variable | Default | Description |
| --- | --- | --- |
| `OWNER_TAKEAWAY_CASH_ENABLED` | `true` | Allow takeaway cash payment requests & owner confirmation |
| `OWNER_TAKEAWAY_QUICK_PIN_ENABLED` | `false` | Enable optional 6-digit quick PIN verification |
| `OWNER_TAKEAWAY_QUICK_PIN` | — | Optional 6-digit numeric quick PIN |
| `OWNER_REALTIME_ENABLED` | `true` | Enable private Supabase Realtime channels for Owner/KDS |
| `SMART_VOICE_ENABLED` | Optional | Feature toggle used in production env for audio/voice cues |

## 7. Web Push Notifications (Optional)

| Variable | Default | Description |
| --- | --- | --- |
| `WEB_PUSH_ENABLED` | `false` | Enable Web Push API and scheduled/worker dispatch |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | — | NIST P-256 (`prime256v1`) Base64URL VAPID keypair |
| `VAPID_KEY_ID` | `v1` | Identifier for active VAPID key |
| `VAPID_SUBJECT` | `mailto:owner@example.com` | Contact URI (`mailto:` or `https:`) sent with VAPID headers |
| `WEB_PUSH_ENCRYPTION_KEYS` / `WEB_PUSH_ACTIVE_ENCRYPTION_KEY_ID` | — / `v1` | AES-256-GCM keyring encrypting stored push subscriptions |
| `WEB_PUSH_DISPATCH_SECRET` | — | Bearer secret (`>= 32` chars) for `/api/internal/push/*` |
| `WEB_PUSH_WORKER_ORIGIN` | `http://localhost:3000` | Internal origin polled by `scripts/push-dispatch-worker.mjs` (`http://app:3000` in Compose) |

## 8. Cloudflare Workers Mapping

In [`cloudflare.config.ts`](../cloudflare.config.ts), required secrets are declared via `bindings.secret()` and non-secret defaults via `bindings.text(...)`. Local `vite dev` / `vite preview` automatically reads secrets from `.env.local` or `.dev.vars`. In production, upload secrets using `cf deploy --secrets-file <path>` or `npx wrangler secret put <NAME> --name qr-ordering-pv`. See [docs/CLOUDFLARE_DEPLOY.md](CLOUDFLARE_DEPLOY.md).
