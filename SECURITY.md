# Security Policy

## Supported Versions

This repository is tracked via `main` and Git tags (`v1.0.0`, `v1.0.1`, `v1.0.2`). No formal long-term support (LTS) or security patch SLA has been published.

| Version | Status |
| --- | --- |
| `main` | Active development |
| `v1.0.2` and earlier tags | Historical snapshots (no backport guarantee) |

## Reporting a Vulnerability

**Do not open a public GitHub issue for security vulnerabilities, exposed secrets, or active exploits.**

A dedicated security contact email has not yet been published in this repository. Please use one of the following private channels:

- **GitHub Private Vulnerability Reporting** (if enabled by the maintainer): use the **Security → Advisories → Report a vulnerability** page on `https://github.com/phohoccode/PhoViet-QR/security`.
- Otherwise, contact the repository maintainer directly through GitHub (`https://github.com/phohoccode`) to request a private disclosure channel before sharing exploit details.

> **Maintainer action required:** Publish a confirmed security contact email address and enable GitHub Private Vulnerability Reporting if desired. No response-time SLA is promised until confirmed by the maintainer.

When reporting a vulnerability, please include:

- Affected route, module, migration, or deployment target (Cloudflare Workers / Docker / Next.js).
- Steps to reproduce or a minimal proof of concept using synthetic/local data only.
- Potential impact and any suggested mitigation.

## Security Architecture & Boundaries

This summary reflects mechanisms implemented in source code as of the current branch:

- **Server- and database-authoritative trust model:** Prices, totals (integer VND), FIFO ticket numbers, order states, and payment confirmations are enforced in PostgreSQL RPCs and server services, not client state.
- **Role-scoped authentication & tenancy:** Owner, KDS, and Platform Admin endpoints verify Supabase Auth sessions and database memberships (`owner_members`, KDS access, platform admin grants) scoped by `store_id`. Suspended stores are gated server-side.
- **Guest browser isolation:** Guest ordering uses opaque `HttpOnly`, `SameSite=Lax` cookies (`__Host-qr_guest` with `Secure` in production) and scoped database grants bound to browser hashes.
- **Cryptographic storage:** Table session codes, 6-digit PINs, takeaway pickup data, Web Push subscriptions, and per-store payOS API/checksum keys are protected with versioned AES-256-GCM encryption keyrings and/or HMAC-SHA256 peppers.
- **Payment webhook verification:** payOS webhooks (`POST /api/webhooks/payments/payos`) verify HMAC signatures against the configured checksum key using constant-time comparison before processing events inside a durable deduplicated inbox.
- **Mutation & transport protections:** Same-origin checks (`checkOrigin`) guard mutating endpoints; `src/config/security-headers.ts` sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy`, Content Security Policy (report-only by default, opt-in enforce via `SECURITY_CSP_ENFORCE=true`), and opt-in HSTS (`SECURITY_HSTS_ENABLED=true`).
- **Image upload hardening:** Enforces streaming payload size caps, safe filename checks, MIME/magic-byte inspection, animation rejection, pixel-limit bounds, and server re-encoding (via `sharp` on Node.js or Cloudflare `IMAGES` binding on Workers).
- **Web Push SSRF defenses:** Endpoints are restricted to allowlisted HTTPS push providers (`fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.push.apple.com`, `*.notify.windows.com`) with redirect blocking. Node.js pins resolved public DNS records; Cloudflare Workers relies on edge egress routing with `redirect: "manual"`.

## Sensitive Data & Secret Handling

- Never commit `.env.local`, `.env.production`, `.dev.vars*`, private keys, or secret files.
- Never place service-role, payOS, encryption, cron, or VAPID private keys in `NEXT_PUBLIC_*` variables or `cloudflare.config.ts`.
- Keep `.env.example` strictly populated with empty or placeholder values.
- Request logging in `src/server/security/api.ts` and `src/server/push/` emits structured events without returning stack traces, SQL errors, provider bodies, or credentials to clients.

## Privacy & Telemetry

- Client IP hashing is performed only when trusted ingress headers are explicitly enabled (`TRUST_PROXY_IP=true`, `VERCEL=1`, or Cloudflare Workers `cf-connecting-ip`).
- Cloudflare Workers configuration enables Workers Logs and Traces (`observability.enabled` and `observability.traces.enabled`) for operational debugging. Review sampling rates and retention in `cloudflare.config.ts` to match your privacy policy.
- No third-party ad/analytics SDK is bundled in `package.json`.
