# SYSTEM FIX 03 — Security Headers & CSP Rollout

## Inventory

| Header | Before | After source policy | Verified target |
|---|---|---|---|
| `Content-Security-Policy-Report-Only` | Missing | Next `headers()` emits Report-Only by default; origins include `'self'`, configured Supabase HTTPS/WSS, reviewed image origins, blob/data image support. | Local build configuration only; hosted response **NOT MEASURED** |
| `Content-Security-Policy` | Missing | Only when `SECURITY_CSP_ENFORCE=true`; explicit operator rollout switch. | **NOT ENABLED** |
| `Strict-Transport-Security` | Missing | Only production + `SECURITY_DEPLOYMENT_ENV=production` + explicit flag + canonical HTTPS `APP_BASE_URL`; `max-age=86400`, no subdomains/preload. | **BLOCKED** until host/routing verified |
| `X-Frame-Options` | Missing globally | `SAMEORIGIN`; CSP `frame-ancestors 'self'`. | Source only |
| `Referrer-Policy` | Present on several APIs | Global `no-referrer`; API contracts retain it. | Source only |
| `X-Content-Type-Options` | Present on API helpers | Global `nosniff`; API contracts retain it. | Source only |
| `Permissions-Policy` | Missing | `geolocation=(self)`, microphone/camera/payment/usb disabled. GPS remains available for Ops Mode. | Source only |
| `Cache-Control` | Private API routes already no-store; public menu has reviewed private revalidation | No broad cache change; auth/order/payment/receipt remain private/no-store. | Source only |

The authoritative owner is `next.config.ts`; no Vercel/Cloudflare header file was present. Route-specific API helpers remain for response contracts. There is no CSP report collector, so no violation payload is stored or exposed.

## Report-Only policy

The policy uses `default-src 'self'`, `base-uri 'self'`, `object-src 'none'`, bounded `connect-src` for the configured Supabase origin and WSS host, reviewed image origins (`self`, Storage, Unsplash, `data:`, `blob:`), `frame-src 'none'`, `frame-ancestors 'self'`, `form-action 'self'`, and `worker-src/manifest-src 'self'`. Development adds only local HMR WSS and `unsafe-eval`; this exception is not emitted in production.

`style-src 'unsafe-inline'` reflects the current Tailwind/React output. The candidate is therefore a compatibility inventory, not an XSS elimination claim. Enforce mode requires a browser review of hydration and all listed flows.

## Rollout and rollback

1. Deploy with `SECURITY_CSP_ENFORCE=false`; collect browser console/Network evidence in an approved preview or staging target.
2. Exercise owner login, QR/menu, Storage upload preview, dine-in order, payOS QR/redirect, receipt, owner dashboard, private Realtime, Voice and geolocation.
3. Record each violation by directive/origin without full URLs, tokens or cookies. Fix or explicitly approve every violation.
4. After operator approval, set `SECURITY_CSP_ENFORCE=true` for the verified deployment and repeat smoke tests.
5. Roll back by setting it to `false` and redeploying. HSTS rollback requires disabling the flag and serving the verified host; do not add preload/includeSubDomains.

HSTS is **not enabled by this change**. Production approval requires verified HTTPS redirect/routing, canonical host, subdomain impact review and a rollback owner. Local/HTTP preview never receives HSTS.

## Evidence status

The policy contract test passes (`tests/unit/security-headers.test.ts`). No browser or hosted response was run because `.env.local` target classification is unresolved and no staging/preview authorization was provided. Therefore Report-Only is **implemented in code**, not claimed as deployed or observed.
