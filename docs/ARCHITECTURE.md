# Architecture

This document reflects the **current repository source of truth** (`src/`, `worker/`, `supabase/migrations/`), covering multi-store support, Platform Admin (`/admin`), Kitchen Display System (`/kitchen/display`), and dual runtime support (Node.js / Docker and Cloudflare Workers via `vinext`).

> Note: The root [`ARCHITECTURE.md`](../ARCHITECTURE.md) is preserved as the original single-store MVP architectural record.

## 1. System Overview

```mermaid
flowchart TB
    subgraph Clients["Browser & PWA Clients"]
        C["Customer UI (/q/[code], /order/[id])"]
        O["Owner Dashboard (/dashboard)"]
        K["Kitchen Display (/kitchen/display)"]
        A["Platform Admin (/admin)"]
    end

    subgraph App["Next.js 16 App Router (Node.js or Cloudflare Workers via vinext)"]
        API["72 API Route Handlers (src/app/api/**)"]
        SVC["Domain Services (src/server/**)"]
        SEC["Security / Auth / Crypto / Origin Guards"]
        IMG["Image Processor (sharp on Node / IMAGES binding on Workers)"]
        CRON["Scheduled Tasks (Cloudflare Cron / Vercel Cron / Push Worker)"]
    end

    subgraph Supabase["Supabase Platform"]
        PG[("PostgreSQL 17 (70 Migrations, RLS, RPCs, pg_cron)")]
        AUTH["Supabase Auth (Owner / KDS / Platform Admin)"]
        ST["Supabase Storage (menu-images bucket)"]
        RT["Supabase Realtime (Private Broadcast)"]
    end

    PAY["payOS / VietQR API"]
    PUSH["Web Push Providers (FCM / Mozilla / Apple / WNS)"]

    C & O & K & A -->|HTTPS / Same-origin| API
    API --> SEC --> SVC
    SVC --> IMG
    CRON --> SVC
    SVC -->|Scoped RPCs & Transactions| PG
    SVC --> AUTH
    SVC --> ST
    PG -->|outbox_events| RT
    RT -.->|Invalidation Hint| O & K
    O & K -.->|Authoritative HTTP Snapshot Fetch| API
    SVC <-->|Create / Query / Cancel Link| PAY
    PAY -->|Signed Webhook| API
    CRON -->|RFC 8291 Encrypted Push| PUSH
```

### Core Architectural Principles

1. **Database-authoritative business state:** Pricing, totals (integer VND), FIFO ticket numbers, order transitions, table session exclusivity, and payment ledger entries are enforced inside PostgreSQL transactions and RPC functions (`supabase/migrations/`).
2. **Hint + Snapshot Realtime pattern:** Database mutations enqueue rows in `outbox_events`. Flushing publishes private broadcast hints via Supabase Realtime; Owner and KDS clients respond by fetching authoritative HTTP snapshots (with polling fallback when Realtime is unavailable or disabled).
3. **Strict multi-store tenant isolation:** Every operational table and RPC scopes access by `store_id`. Suspended stores are gated server-side.
4. **No secret leakage to client bundles:** Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are exposed to browser code.

## 2. Order, Payment & FIFO Lifecycle

```mermaid
sequenceDiagram
    actor Guest
    participant API as Next.js API
    participant DB as PostgreSQL (Supabase)
    participant payOS
    actor Owner as Owner / KDS

    alt Dine-in (authorized table session)
        Guest->>API: POST /api/public/orders
        API->>DB: Validate menu/prices, lock ticket_counters, assign FIFO ticket
        DB-->>API: status = accepted, ticket_no assigned
        API->>DB: Schedule outbox flush
    else Takeaway (VietQR / payOS)
        Guest->>API: POST /api/public/orders
        API->>DB: Create order (pending_payment) + payment intent
        API->>payOS: Create payment link (orderCode)
        payOS-->>Guest: QR / checkout URL
        payOS->>API: POST /api/webhooks/payments/payos (signed)
        API->>API: Verify HMAC signature (constant-time)
        API->>DB: Deduplicate webhook inbox, record payment, assign FIFO ticket
    else Takeaway (Cash at counter)
        Guest->>API: POST /api/public/orders/[id]/request-cash-payment
        Owner->>API: POST /api/owner/orders/[id]/confirm-cash-payment
        API->>DB: Record cash payment, assign FIFO ticket
    end

    DB-->>Owner: Realtime hint -> GET /api/owner/orders or /api/kitchen/snapshot
    Owner->>API: preparing -> ready -> completed (or cancel dine-in with version check)
```

- **Dine-in sessions** support `PIN_REQUIRED`, `QR_QUICK`, and `QR_QUICK_WITH_LOCATION`. Open sessions snapshot their entry policy; settled sessions expose immutable receipts (default 48-hour retention policy subject to browser expiry).
- **Takeaway orders** do not receive a kitchen FIFO ticket until payment is verified by signed payOS webhook/reconciliation or confirmed by the owner at the counter. In current `main`, paid takeaway orders move directly into FIFO preparing without requiring pickup code verification (`20261125000500_takeaway_auto_fifo_no_pickup_code.sql`).

## 3. Codebase Module Boundaries

| Directory | Responsibility |
| --- | --- |
| `src/app/` | 9 App Router pages and 72 API route handlers (grouped by `public`, `owner`, `kitchen`, `admin`, `internal`, `webhooks`, `pwa`, `health`) |
| `src/components/` | UI components organized by domain (`ui/`, `customer/`, `owner/`, `kitchen/`, `admin/`, `home/`, `shared/`) |
| `src/features/` | Client-side API wrappers, cart store, image compression/upload orchestration, Realtime & push client hooks |
| `src/config/security-headers.ts` | Build-time CSP, HSTS, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy` rules |
| `src/lib/` | Env validation, Zod schemas, store presets (`pho_noodle`, `cafe_tea`, `rice_bistro`, `hotpot_grill`, `custom`), Supabase clients, QR/VietQR helpers |
| `src/server/` | Server-only services: auth guards, AES-256-GCM/HMAC crypto, QR/sessions, menu/storage, orders, payments/payOS, push dispatcher, Realtime outbox publisher, reports, admin |
| `src/types/contracts/` | Shared TypeScript types and runtime status constants (`@contracts` alias) |
| `worker/` | Cloudflare Workers custom entrypoint (`fetch` delegated to `vinext/server/fetch-handler` + `scheduled` cron triggers) |
| `supabase/` | 70 ordered SQL migrations, local `config.toml`, `seed.sql`, and maintenance SQL under `supabase/operations/` |

## 4. Runtime & Deployment Adaptation

The same application code runs on **Node.js (Next.js / Docker / Vercel)** and **Cloudflare Workers (`vinext` + `cf`)** using clean adapter boundaries:

| Concern | Node.js / Docker Runtime | Cloudflare Workers (`workerd`) Runtime |
| --- | --- | --- |
| Build & Entry | `next build` (`output: "standalone"`) | `vite build` via `vinext` + `worker/index.ts` |
| Image Processing | `src/server/images/processor.ts` (`sharp` / libvips) | `src/server/images/processor.cloudflare.ts` (`env.IMAGES` binding, aliased in `vite.config.ts`) |
| `next/image` Optimization | Next.js built-in optimizer | `@vinext/cloudflare` `imagesOptimizer()` + `IMAGES` binding |
| Web Push Transport | `node:https` with DNS pinning (`node:dns/promises`) | Native `fetch(..., { redirect: "manual" })` with allowlisted HTTPS hosts |
| IP CIDR Validation | Pure TypeScript IPv4/IPv6 matcher (`src/server/push/subscription.ts`) | Same (avoids unsupported `node:net` `BlockList`) |
| Proxy Client IP | `x-forwarded-for` (when `TRUST_PROXY_IP=true` or `VERCEL=1`) | Prefers `cf-connecting-ip` when running on Workers |
| Scheduled Jobs | `vercel.json` cron routes or `compose.push.yaml` worker (5s poll) | `worker/index.ts` `scheduled()` (`* * * * *` and `0 3 * * *`) |

```mermaid
flowchart LR
    REQ["HTTPS Request"] --> EDGE["Cloudflare Edge (phoviet.work)"]
    EDGE --> ASSETS["Static Assets (/_next/static/*)"]
    EDGE --> WORKER["Worker: qr-ordering-pv (vinext)"]
    CRON1["Cron: * * * * *"] --> WORKER
    CRON2["Cron: 0 3 * * *"] --> WORKER
    WORKER --> IMAGES["IMAGES Binding"]
    WORKER --> SUPA["Supabase (DB / Auth / Storage / Realtime)"]
    WORKER --> PAYOS["payOS API"]
    WORKER --> PUSH["Web Push Providers"]
```

## 5. Database Domains (70 Migrations)

- **Tenancy & Access:** `stores`, `owner_members`, `dining_tables`, `qr_codes`, `table_sessions`, `guest_browser_contexts`, `guest_access`, `operation_requests`, `security_rate_buckets`, platform admin grants, KDS bootstrap identities.
- **Menu & Storage:** `menu_categories`, `menu_items`, `menu_item_options`, `menu_item_variants`, `menu_image_assets`, and the `menu-images` Storage bucket.
- **Orders & Financial Ledger:** `orders`, `order_items`, `order_requests`, `order_events`, `ticket_counters`, `payment_intents`, `payment_webhook_inbox`, `payments`, `takeaway_cash_requests`, `takeaway_payment_renewals`, `payment_reconciliation_events`, `pickup_credentials`, `session_checkout_snapshots`, `session_settlements`, `session_receipts`, per-store payment configs.
- **Delivery & Notifications:** `outbox_events`, `realtime_outbox_archive`, `realtime_delivery_config`, `owner_push_subscriptions`, `push_events`, `push_notification_deliveries`.
