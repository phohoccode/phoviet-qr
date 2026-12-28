<p align="center">
  <img src="public/social/share-1200x630.png" alt="Pho Viet QR Ordering banner showing a smartphone scanning a QR code beside a bowl of pho" width="100%" />
</p>

<h1 align="center">Phở Việt · QR Ordering</h1>

<p align="center">
  <strong>Scan. Order. Track in real time.</strong><br />
  Multi-store QR ordering for dine-in and takeaway, built with Next.js, Supabase, payOS/VietQR, and Cloudflare Workers.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16.4.6-000000?logo=nextdotjs&logoColor=white" alt="Next.js 16.4.6" />
  <img src="https://img.shields.io/badge/React-19.3.1-149ECA?logo=react&logoColor=white" alt="React 19.3.1" />
  <img src="https://img.shields.io/badge/TypeScript-5.9.3-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5.9.3" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL%2017-3ECF8E?logo=supabase&logoColor=white" alt="Supabase PostgreSQL 17" />
  <img src="https://img.shields.io/badge/Cloudflare%20Workers-vinext-F38020?logo=cloudflare&logoColor=white" alt="Cloudflare Workers with vinext" />
  <img src="https://img.shields.io/badge/License-Unspecified%20(private)-lightgrey" alt="License unspecified" />
</p>

<p align="center">
  <strong>English</strong> · <a href="README.vi.md">Tiếng Việt</a>
</p>

<p align="center">
  <a href="https://phoviet.work">Live Site</a> ·
  <a href="#key-features">Features</a> ·
  <a href="#architecture-overview">Architecture</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#deployment">Deployment</a> ·
  <a href="docs/README.md">Documentation</a>
</p>

---

## Overview

**Phở Việt QR Ordering** (`qr-ordering-pv`) is a full-stack web application for restaurants, cafés, and food stalls to run QR-based ordering across **dine-in** and **takeaway** channels. Guests scan a table or counter QR code to browse the menu, customize items, pay, and follow order progress directly in a mobile browser—no app install or customer account required. Store owners manage orders, tables, menus, VietQR payments, and daily revenue from a centralized dashboard, kitchen staff run live tickets on a dedicated Kitchen Display System (KDS), and platform operators provision and configure multiple stores from a Super Admin console.

### Why This Project?

- **Server-authoritative pricing and payments:** Prices, order totals (integer VND), FIFO queue numbers, and payment status transitions are computed and verified in PostgreSQL transactions and server-side services—never trusted from client payloads.
- **Conflict-safe dine-in sessions:** Exclusive table sessions (`PIN_REQUIRED`, `QR_QUICK`, or `QR_QUICK_WITH_LOCATION`) prevent accidental scans or concurrent session hijack across tables.
- **One fair queue across channels:** Dine-in orders and verified takeaway orders enter a single per-store, per-day FIFO ticket sequence guarded by row locks in PostgreSQL.
- **Multi-store ready:** Store presets (`pho_noodle`, `cafe_tea`, `rice_bistro`, `hotpot_grill`, `custom`), dynamic kitchen stations, per-store encrypted payOS credentials, and suspended-store enforcement allow operating multiple venues from one deployment.
- **Flexible deployment:** Runs on **Cloudflare Workers** via [`vinext`](https://github.com/cloudflare/vinext) (configured for `phoviet.work`), **Docker** standalone Node.js, or **Vercel** cron scheduling.

---

## Key Features

> **Status legend:** **Available** (on `main`)

| Audience | Capability | Status |
| --- | --- | --- |
| **Customers** | Table & takeaway QR menu browsing, category filters, Vietnamese accent-insensitive search, item variants/toppings, notes, and client-persisted cart revalidated on submit | Available |
| **Customers** | Exclusive table session entry (`PIN_REQUIRED`, `QR_QUICK`, `QR_QUICK_WITH_LOCATION`), multi-round ordering per session, live order tracking, and immutable paid receipts | Available |
| **Customers** | Takeaway checkout via **payOS / VietQR** (with payment renewal and payOS cancel sync) or **cash payment request at counter** | Available |
| **Store Owners** | Unified FIFO order queue with cursor pagination (`P02`), delta sync, order status transitions (`accepted` → `preparing` → `ready` → `completed`), and version-checked dine-in cancellation (`C01`) | Available |
| **Store Owners** | Owner-assisted dine-in order placement on active table sessions, counter cash confirmation, and takeaway reconciliation | Available |
| **Store Owners** | Table & QR code lifecycle management (create, rotate, archive/reuse labels, reveal/rotate 6-digit PIN, close empty session, bill settlement with VietQR or cash change calculator, thermal receipt printing) | Available |
| **Store Owners** | Menu, category, variant, and image management with client-side WebP compression (`browser-image-compression`), strict server validation, and scheduled orphan cleanup | Available |
| **Store Owners** | Daily revenue reports (Vietnam timezone `Asia/Ho_Chi_Minh`) by channel, category, and payment method, reconciliation warnings, and CSV export | Available |
| **Store Owners** | Per-channel order admission controls, store branding/profile settings, bank transfer settings, and dynamic PWA manifests | Available |
| **Store Owners** | Optional **Web Push notifications** (VAPID + `public/sw.js`) for background alerts when the dashboard is closed (requires `WEB_PUSH_ENABLED=true` and dispatcher/cron) | Available |
| **Kitchen Staff** | Dedicated Kitchen Display System (`/kitchen/display`) with dynamic store station routing, batch summary/ticket modes, per-station serving, live Realtime updates, and ring/speech audio cues | Available |
| **Platform Admins** | Super Admin console (`/admin`) to provision stores, assign Owner & KDS accounts, seed presets, manage encrypted per-store payOS credentials, suspend/activate stores, and view aggregate stats | Available |
| **Edge Runtime** | Cloudflare Workers deployment via `vinext`, `IMAGES` binding image processor, `fetch`-based Web Push transport, and Worker Cron Triggers | Available |

---

## Preview

<p align="center">
  <img src="public/images/customer-menu-ui.webp" alt="Customer mobile item detail drawer showing drink photo, VND price, order note input, quantity stepper, and add-to-cart button" width="320" />
</p>

<p align="center">
  <sub>Actual mobile UI asset from <code>public/images/customer-menu-ui.webp</code> (Vietnamese storefront UI). Additional desktop dashboard, KDS, and Super Admin screenshots have not yet been committed to the repository.</sub>
</p>

---

## Architecture Overview

```mermaid
flowchart TB
    subgraph Clients["Browser & PWA Clients"]
        C["Customer Mobile UI (/q/[code], /order/[id])"]
        O["Owner Dashboard (/dashboard)"]
        K["Kitchen Display (/kitchen/display)"]
        A["Platform Admin (/admin)"]
    end

    subgraph App["Application Layer (Next.js 16 App Router)"]
        R["72 API Route Handlers (/api/**)"]
        S["Domain Services (src/server/**)"]
        W["Background Jobs (Cron / Push Worker)"]
    end

    subgraph Data["Supabase Backend"]
        PG[("PostgreSQL 17 (70 Migrations, RLS, RPCs)")]
        AUTH["Supabase Auth (Owner / KDS / Admin)"]
        ST["Supabase Storage (menu-images)"]
        RT["Supabase Realtime (Private Broadcast)"]
    end

    PAY["payOS / VietQR API"]
    PUSH["Web Push Services (FCM / Mozilla / Apple / WNS)"]

    C & O & K & A -->|Same-origin HTTPS| R
    R --> S
    W --> S
    S -->|Scoped RPCs & Transactions| PG
    S --> AUTH
    S --> ST
    PG -->|Outbox Events| RT
    RT -.->|Invalidation Hints| O & K
    S <-->|Create / Verify / Cancel| PAY
    PAY -->|Signed Webhook| R
    W -->|RFC 8291 Encrypted Push| PUSH
```

For detailed module boundaries, trust zones, FIFO mechanics, data model overview, and Cloudflare Workers vs. Node.js runtime adaptation, see **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Framework & UI** | Next.js `16.4.6` (App Router), React `19.3.1`, TypeScript `5.9.3`, Tailwind CSS `4.3.3`, `lucide-react` `1.61.0` |
| **Validation** | Zod `4.6.7` |
| **Backend & Database** | Supabase PostgreSQL 17 (RLS, SQL RPCs, `pg_cron`), Supabase Auth (`@supabase/ssr` `0.12.7`), Supabase Storage, Supabase Realtime (`@supabase/supabase-js` `2.118.0`) |
| **Payments & QR** | payOS (`@payos/node` `2.0.5`), VietQR bank logos, `qrcode` `1.5.4` |
| **Images** | Client: `browser-image-compression` `2.0.2` · Server (Node.js): `sharp` `0.35.5` · Server (Cloudflare Workers): `IMAGES` binding |
| **Notifications** | `web-push` `3.6.7` + W3C Service Worker (`public/sw.js`) + browser audio cues |
| **Edge Deployment** | `vinext` `1.4.9`, `@vinext/cloudflare` `1.5.1`, `@cloudflare/vite-plugin` `2.2.3`, Vite `8.4.6`, `cf` `1.4.0` |
| **Testing & Tooling** | Vitest `5.0.5`, Playwright `1.64.1`, ESLint `9.39.5` (`eslint-config-next` `16.4.6`) |

---

## Project Structure

```text
phoviet-qr/
├── src/
│   ├── app/                  # App Router pages (9) & API route handlers (72)
│   │   ├── (customer)/       # /q/[code], /order/[id]
│   │   ├── (owner)/          # /login, /dashboard
│   │   ├── admin/            # /admin/login, /admin
│   │   ├── kitchen/          # /kitchen (redirect), /kitchen/display
│   │   └── api/              # public, owner, kitchen, admin, internal, webhooks, pwa, health
│   ├── components/           # UI primitives, customer, owner, kitchen, admin, shared components
│   ├── config/               # Security header rules (CSP, HSTS, Permissions-Policy)
│   ├── features/             # Client API clients, cart store, image upload, Realtime & push hooks
│   ├── hooks/                # Shared React hooks
│   ├── lib/                  # Env schemas, validations (Zod), Supabase clients, presets, QR helpers
│   ├── server/               # Server-only domain services, auth guards, crypto, payments, push
│   ├── styles/               # Theme stylesheet
│   └── types/contracts/      # Shared TypeScript contracts
├── worker/                   # Cloudflare Workers custom entrypoint (fetch + scheduled cron)
├── supabase/
│   ├── migrations/           # 70 ordered PostgreSQL migrations
│   ├── operations/           # SQL runbooks (Realtime scheduler, pg_cron maintenance, sync)
│   └── seed.sql              # Local database seed
├── scripts/                  # Dev launcher, bootstrap scripts, push worker, QA/benchmark scripts
├── tests/                    # auth, unit, ui, db, and integration Vitest/Playwright suites
├── public/                   # PWA manifests, sw.js, icons, brand assets, sounds, vendored compressor
├── docs/                     # Guides, API/config references, contracts, design specs, audits, reports
├── cloudflare.config.ts      # Cloudflare Workers configuration (cf CLI)
├── vite.config.ts            # vinext + Cloudflare Vite plugin configuration
├── Dockerfile                # Standalone Node.js production image
├── compose.production.yaml   # Production Docker Compose service
├── compose.push.yaml         # Optional Web Push dispatcher companion container
└── vercel.json               # Cron schedule configuration for Vercel deployments
```

---

## System Requirements

- **Node.js:** `>= 22.13.1 < 23` (from `package.json` `engines` and `.nvmrc` for Next.js/Docker; **Cloudflare `cf` CLI requires Node.js `>= 22.19.0`**)
- **npm:** `>= 10.9.2 < 11`
- **Supabase:** Local Supabase CLI (with Docker) for database/integration tests, or a Supabase Cloud project with migrations applied
- **Windows + Cloudflare local `workerd`:** Latest Microsoft Visual C++ Redistributable (`x64`)

---

## Quick Start

### 1. Clone and install dependencies

```bash
git clone https://github.com/phohoccode/PhoViet-QR.git
cd PhoViet-QR
npm ci
```

### 2. Configure environment variables

```bash
cp .env.example .env.local
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

Populate the required Supabase credentials, cryptographic keyrings, and optional payOS / Web Push settings. See **[docs/CONFIGURATION.md](docs/CONFIGURATION.md)** for every variable, safe key-generation guidance, and build-time vs. runtime scoping.

### 3. Start local Supabase and apply migrations (optional for remote Supabase)

```bash
npm run supabase:start
npm run db:migrate
npm run db:seed
```

The checked-in `supabase/config.toml` serves local API on `http://127.0.0.1:15421` and PostgreSQL on port `15422`.

### 4. Start the development server

**Standard Next.js runtime:**

```bash
npm run dev
```

`npm run dev` runs startup bootstrap hooks (`scripts/bootstrap-startup.mjs`), launches Next.js at `http://localhost:3000`, and automatically starts the local Web Push dispatcher when `WEB_PUSH_ENABLED=true`.

**Cloudflare Workers runtime (`vinext` + `workerd`, requires Node.js `>= 22.19.0`):**

```bash
npm run dev:vinext
```

Key local routes:

| Route | Purpose |
| --- | --- |
| `/` | Public landing page |
| `/q/[code]` | Customer QR ordering menu (table or takeaway) |
| `/order/[id]` | Customer order tracking & payment status |
| `/login` · `/dashboard` | Store Owner sign-in and operations dashboard |
| `/kitchen/display` | Kitchen Display System (KDS) |
| `/admin/login` · `/admin` | Platform Super Admin console |
| `/api/health` | Liveness endpoint (`{"status":"ok"}`) |

---

## Configuration

All variables are templated in [`.env.example`](.env.example). Major groups:

1. **Supabase:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
2. **Account bootstrap:** `OWNER_BOOTSTRAP_*`, `KDS_BOOTSTRAP_*`, `PLATFORM_ADMIN_BOOTSTRAP_*`
3. **Cryptographic keyrings:** `TABLE_SESSION_*`, `TABLE_PIN_*`, `PICKUP_*`, `PAYMENT_CREDENTIALS_*` (32-byte base64 AES-256-GCM / HMAC keys)
4. **Canonical origins & security headers:** `APP_ORIGIN`, `APP_BASE_URL`, `TRUST_PROXY_IP`, `SECURITY_DEPLOYMENT_ENV`, `SECURITY_CSP_ENFORCE`, `SECURITY_HSTS_ENABLED`
5. **Payments (payOS / VietQR):** `PAYOS_*`, `PAYMENT_RETURN_ORIGIN`, `PAYMENT_RECONCILE_SECRET`, optional `PAYOS_STORE_CONFIGS_JSON`
6. **Feature flags & Web Push:** `OWNER_TAKEAWAY_CASH_ENABLED`, `OWNER_TAKEAWAY_QUICK_PIN_ENABLED`, `OWNER_REALTIME_ENABLED`, `WEB_PUSH_ENABLED`, `VAPID_*`, `WEB_PUSH_*`, `CRON_SECRET`

See **[docs/CONFIGURATION.md](docs/CONFIGURATION.md)** for the full reference.

---

## Testing

| Command | Scope |
| --- | --- |
| `npm run typecheck` | Runs `next typegen && tsc --noEmit` |
| `npm run lint` | Runs `eslint . --max-warnings=0` |
| `npm run test:auth` | Auth, route guards, bootstrap, and security unit tests (`tests/auth/`) |
| `npx vitest run --config tests/unit/vitest.config.mts` | Unit tests for domain logic, crypto, payments, push, images, and Cloudflare adapters (`tests/unit/`) |
| `npx vitest run --config tests/ui/vitest.config.mts` | UI component and state tests (`tests/ui/`) |
| `npm run test:db` | Database tests against isolated local Supabase (`tests/db/`) |
| `npx vitest run --config tests/integration/vitest.config.mts` | Full integration tests against local Supabase (`tests/integration/`) |
| `npm run test:http` | Local HTTP smoke test (`tests/db/http-smoke.mjs`) |
| `npm run test:realtime:browser` | Playwright Realtime browser acceptance test |

---

## Deployment

| Target | Configuration | Guide |
| --- | --- | --- |
| **Cloudflare Workers (`vinext` + `cf`)** | `cloudflare.config.ts`, `vite.config.ts`, `worker/index.ts` | [docs/CLOUDFLARE_DEPLOY.md](docs/CLOUDFLARE_DEPLOY.md) |
| **Docker (Standalone Node.js)** | `Dockerfile`, `compose.production.yaml`, `compose.push.yaml` | [docs/deployment/DOCKER_PRODUCTION.md](docs/deployment/DOCKER_PRODUCTION.md) |
| **Existing VPS with Nginx** | `nginx/phoviet.conf.example` | [docs/DEPLOY_NGINX_EXISTING_VPS.md](docs/DEPLOY_NGINX_EXISTING_VPS.md) |
| **Vercel Cron Schedules** | `vercel.json` | Schedules `/api/internal/menu-images/cleanup` and `/api/internal/payments/reconcile` |

> After moving to a new canonical domain, update **Supabase Auth** (`Site URL` and `Redirect URLs`) and **payOS Webhook URL** (`https://<your-domain>/api/webhooks/payments/payos`).

---

## Documentation

Browse the full index at **[docs/README.md](docs/README.md)**:

- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — Current system architecture, data model, FIFO flow, and runtime diagrams
- **[docs/API_REFERENCE.md](docs/API_REFERENCE.md)** — Complete catalog of all 72 API route handlers and auth boundaries
- **[docs/CONFIGURATION.md](docs/CONFIGURATION.md)** — Environment variable and secret keyring reference
- **[docs/CLOUDFLARE_DEPLOY.md](docs/CLOUDFLARE_DEPLOY.md)** — Cloudflare Workers (`vinext`) deployment guide
- **[docs/ROADMAP.md](docs/ROADMAP.md)** — Released milestones, unreleased work, and known limitations
- **[CHANGELOG.md](CHANGELOG.md)** — Version history following Keep a Changelog
- **[DEVELOPMENT.md](DEVELOPMENT.md)** — Vietnamese local development guide

---

## Known Limitations

- **No checked-in CI workflow:** Automated GitHub Actions workflows for lint, typecheck, tests, and migrations are not yet configured in `.github/workflows/`.
- **Health endpoint is liveness-only:** `GET /api/health` returns `{"status":"ok"}` without checking Supabase connectivity.
- **Legacy root docs:** Root `ARCHITECTURE.md`, `PRD.md`, `PLAN.md`, `TASKS.md`, `UI.md`, and `PROJECT_CONTEXT.md` preserve earlier MVP/audit history and predate multi-store `/admin` and `/kitchen` changes.
- **Package version mismatch:** `package.json` lists `"version": "0.1.0"` while Git tags are `v1.0.0`, `v1.0.1`, and `v1.0.2`.

---

## Contributing, Security & Support

- **Contributing:** See [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- **Security:** Please follow [SECURITY.md](SECURITY.md). Do **not** disclose vulnerabilities, secrets, or credentials in public issues.
- **Support:** See [SUPPORT.md](SUPPORT.md).
- **Third-Party Notices:** See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

## License

**No license file (`LICENSE`) is currently present in this repository**, and `package.json` sets `"private": true` without a `license` field. Until the repository owner explicitly chooses and adds a license, all rights are reserved by default and this codebase should **not** be treated as open source or redistributed without permission.
