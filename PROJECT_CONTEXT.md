# Pho Viet QR Ordering

Project context and repository audit for `main` at `fbc3250`, 2026-11-23 (Vietnam time). The audit covers the working tree, including 236 pre-existing deletions under `docs/`. Local checks ran in an isolated copy of the tracked working files. A comparison copy restored the 22 files in `docs/contracts/` from the same commit to isolate the impact of those deletions. Local and production environment files were excluded from both checks.

## Audit findings

| Priority | Finding and evidence | Follow-up |
| --- | --- | --- |
| P0 | **Contract deletion blocks builds and tests.** `@contracts` aliases `docs/contracts/types.ts`, which exports runtime status constants as well as types. Several features import it by relative path. Cart and menu tests consume JSON fixtures in the same directory. TypeScript produced 119 unresolved-module diagnostics, and Docker failed at `COPY docs/contracts`. Restoring the contract directory in the audit copy resolved the TypeScript and auth failures. [TypeScript config](tsconfig.json) / [Dockerfile](Dockerfile) / [Cart fixtures](tests/unit/cart/fixtures.ts) / [Order validation](src/lib/validations/orders.ts) | Restore the required files or move the contracts and fixtures into source/test directories, then update aliases, imports and the Docker build context together. |
| P1 | **The locked Next.js version has published security advisories.** `npm audit --omit=dev` flags production dependency `next@16.4.2` as moderate and identifies `16.4.6` as the fix. The first production build compiled and generated routes before Next exited on its security advisory check. The full audit reports eight affected packages at moderate severity, including seven development dependency entries. [Package manifest](package.json) / [Lockfile](package-lock.json) | Upgrade Next.js and compatible Next.js packages, regenerate the lockfile and rerun the build and audit. |
| P1 | **The Docker build omits the Supabase publishable key.** The builder receives `NEXT_PUBLIC_SUPABASE_URL` and `APP_BASE_URL`. `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is supplied through the runtime environment file, but Next inlines public variables at build time. The owner browser Realtime transport calls `getClientEnv()`, which requires the key. This can leave the owner dashboard using polling even when private Realtime is enabled. [Dockerfile](Dockerfile) / [Compose](compose.production.yaml) / [Public environment schema](src/lib/env/client.ts) / [Owner transport](src/features/realtime/owner-transport.ts) | Pass the publishable key at build time and verify the private subscription in a built image. Keep the service-role key runtime-only. |
| P1 | **The container setup does not schedule payment reconciliation or menu image cleanup.** The schedules ship in `vercel.json`. The Compose files define the app and an optional Web Push worker. A VPS deployment using only these files can leave payment retries or uncertain results unprocessed and deleted image files waiting for cleanup. The actual VPS job configuration was outside the audit. [Vercel schedules](vercel.json) / [Production Compose](compose.production.yaml) / [Push Compose](compose.push.yaml) / [Payment reconciliation](src/app/api/internal/payments/reconcile/route.ts) / [Menu cleanup](src/app/api/internal/menu-images/cleanup/route.ts) | Record the VPS job owner, schedules and authentication method and verify successful executions under staging. |
| P1 | **Daily revenue warnings are hidden.** `DailyRevenueReconciliationBanner` returns `null` unconditionally before its JSX. The three banner tests fail even with all contracts present. The public README describes automatic reconciliation warnings, and SQL returns warning data that the dashboard discards. [Banner](src/components/owner/reports/DailyRevenueReconciliationBanner.tsx) / [Banner tests](tests/ui/owner/daily-revenue-report.test.ts) / [Revenue SQL](supabase/migrations/20261030000200_existing_takeaway_cash_b02.sql) / [README](README.md) | Restore conditional warning rendering and verify both positive and negative adjustments, discrepancies and refund notices. |
| P2 | **Container CSP and HSTS flags are configured too late.** Next generates these headers at build time and the builder receives neither `SECURITY_CSP_ENFORCE` nor `SECURITY_HSTS_ENABLED` and `SECURITY_DEPLOYMENT_ENV`. Runtime environment changes alone cannot update the built header rules. The strict CSP candidate also needs a hydration-compatible script policy before enforcement. [Next config](next.config.ts) / [Header rules](src/config/security-headers.ts) / [Dockerfile](Dockerfile) | Document the build-time inputs and check actual response headers and hydration served through HTTPS. |
| P2 | **Home and admission UI tests diverge from the rendered screens.** One test expects different home footer copy. Two admission tests expect different headings and a global control in the admission card. The current UI still renders separate controls for dine-in and takeaway. [Home test](tests/ui/home/public-homepage.test.ts) / [Admission tests](tests/ui/owner/store-admission-control-card.test.ts) / [Admission card](src/components/owner/settings/StoreAdmissionControlCard.tsx) | Verify the intended location or availability of the global control and update the tests to assert the intended behavior. |
| P2 | **The VAPID configuration fixture is intermittent.** Its generated ECDH private key can have 31 bytes. The parser expects the canonical 32-byte representation and rejects the shorter fixture before validating the contact URI. An isolated sample produced eight 31-byte results in 2,048 key generations, and the 13-test file passed on rerun. [VAPID test](tests/unit/web-push-config-p01.test.ts) / [VAPID validation](src/server/push/config.ts) | Use canonical, deterministic test keys. |
| P2 | **Repository quality checks depend on manual execution.** The repository has no checked-in CI workflow or aggregate test script. `DEVELOPMENT.md` lists the UI suite but omits the separate auth, unit, database and integration suites. The test named `fresh-migration` applies the first four migrations and checks their grants. A clean Supabase start exercises the full chain. [Package scripts](package.json) / [Development guide](DEVELOPMENT.md) / [Migration test](tests/integration/fresh-migration.test.ts) | Run typecheck, lint, unit/auth/UI, full fresh migrations and production build in CI. Run DB and integration checks against the isolated local Supabase project. |
| P2 | **Container health checks measure liveness only.** `/api/health` returns a constant `200`, including when Supabase is unreachable. Compose also uses that liveness check before starting the optional Web Push worker. [Health route](src/app/api/health/route.ts) / [Dockerfile](Dockerfile) / [Push Compose](compose.push.yaml) | Keep the liveness endpoint cheap and monitor dependency readiness, reconciliation age, Realtime outbox lag and Push worker status separately. |

Use the working tree as the release candidate, with the P0 contract dependency as the immediate build blocker. Production deployment status, live traffic, provider credentials and production database policies remain unverified.

## Product and architecture

Pho Viet is a Vietnamese QR ordering web app for dine-in and takeaway. Guests enter from a QR code and order without an account. Owners use Supabase Auth and a store membership to manage the kitchen queue, table sessions, menu, payment settings, order admission and revenue. Web Push and Vietnamese speech notifications serve the owner workflow. [README](README.md) / [PRD](PRD.md) / [UI specification](UI.md)

The stack is Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4 and Zod with Node 22, plus Supabase PostgreSQL 17, Auth, Storage and private Realtime. Integrations include payOS/VietQR, the Web Push service worker and browser speech synthesis. Most ordering flows follow this path through the code.

```text
Page -> React component / feature hook -> same-origin /api route
  -> Zod validation + owner membership or guest context
  -> domain service -> scoped Supabase RPC -> PostgreSQL transaction
  -> database event / outbox -> notification hint -> authorized HTTP snapshot
```

At audit start the repository held 328 files in `src/`, 193 in `tests/`, 42 SQL migrations and 56 API route files. UI and interaction state live in `src/components/` and `src/features/`. Service logic lives in `src/server/`, validation in `src/lib/validations/`, and shared auxiliary types in `src/types/contracts/`. The root architecture and plan describe earlier design intent. Use route handlers, validation schemas, the active SQL function definitions and tests when behavior has evolved. [Architecture](ARCHITECTURE.md) / [Package manifest](package.json) / [Migrations](supabase/migrations)

## Domain flows and source map

| Area | Current implementation |
| --- | --- |
| **QR and guest access** | `/q/[code]` resolves a table or takeaway QR and loads its store menu. Table entry supports `PIN_REQUIRED`, `QR_QUICK` and `QR_QUICK_WITH_LOCATION`. An open session snapshots its entry policy. Guest access is bound to a browser context and scoped grant. Exclusive claim and owner-mediated recovery protect the occupied session. [QR entry](src/app/%28customer%29/q/%5Bcode%5D/page.tsx) / [QR service](src/server/qr/service.ts) / [Table session service](src/server/table-sessions/service.ts) / [Entry migration](supabase/migrations/20261026000300_qr_quick_exclusive_i02.sql) |
| **Menu and cart** | Owner-managed categories, menu items, variants, options and image assets feed the public projection. The browser persists a draft by QR/context, then revalidates it against the menu and table session before sending an order. The server computes amounts in VND and stores item, price and option snapshots. [Customer container](src/components/customer/CustomerQRContainer.tsx) / [Cart domain](src/features/cart/domain.ts) / [Cart storage](src/features/cart/storage.ts) / [Menu service](src/server/menu/service.ts) / [Menu storage](src/server/menu/storage.ts) |
| **Dine-in and FIFO** | An authorized guest can create multiple orders for an open session. Accepted orders get a FIFO ticket scoped by store and business date. The owner claims work and moves orders through `accepted`, `preparing`, `ready` and `completed`. Eligible dine-in orders can be cancelled with an expected version and audit reason. Cancellation preserves the ticket and excludes the order from the bill. [Order service](src/server/orders/service.ts) / [Owner service](src/server/orders/owner-service.ts) / [FIFO migration](supabase/migrations/20261023000700_dine_in_orders_fifo.sql) / [Cancellation migration](supabase/migrations/20261031000200_order_cancellation_c01.sql) |
| **Dine-in settlement** | Billing uses a session bill version and checkout snapshot. Owner actions begin or cancel checkout, confirm receipt of payment, and close the session. An empty session has a separate guarded close action. A settled closed session can expose an immutable guest receipt through a scoped grant, with a default receipt policy of 48 hours subject to browser expiry. [Billing service](src/server/table-sessions/billing.ts) / [Lifecycle](src/server/table-sessions/lifecycle.ts) / [Receipt migration](supabase/migrations/20261024001600_closed_session_receipts.sql) |
| **Takeaway payment and pickup** | Takeaway creates an order and payment intent. payOS provisioning and renewal issue a payment link. Signed events enter a durable inbox for rule and amount checks. Reconciliation handles retry and review states. The guest can ask to pay cash at the counter and the owner confirms receipt through the B02 flow. Acceptance and FIFO admission follow payment confirmation. Pickup credentials gate handoff. The older H01 owner-created cash service has separate compatibility surfaces. [Payment service](src/server/payments/service.ts) / [payOS adapter](src/server/payments/payos.ts) / [Cash service](src/server/payments/takeaway-cash.ts) / [Legacy cash](src/server/orders/legacy-owner-cash.ts) / [Pickup](src/server/pickup/service.ts) |
| **Owner dashboard** | `/dashboard` uses a server page guard and loads client views for the order queue, tables, menu, settings and daily revenue. P02 loads cursor-based order windows and requests deltas on status changes. C01 adds dine-in cancellation with state/version checks. [Dashboard](src/app/%28owner%29/dashboard/page.tsx) / [Owner shell](src/components/owner/OwnerShell.tsx) / [Orders window](src/features/owner/orders-window.ts) / [P02 migration](supabase/migrations/20261031000100_owner_orders_p02_pagination.sql) |
| **Reports and admission** | Daily revenue reads protected settlement/payment data, groups it by channel, category and payment method, shows reconciliation differences and exports CSV. Vietnam business dates use `Asia/Ho_Chi_Minh`. Admission controls include store and per-channel state and rate policies. [Revenue service](src/server/reports/daily-revenue.ts) / [CSV export](src/components/owner/reports/csv-export.ts) / [Ordering settings](src/server/settings/ordering.ts) / [Capacity migration](supabase/migrations/20261024001700_capacity_admission_rate_limits.sql) |
| **Realtime, voice and push** | SQL outbox events generate private owner hints. Authorized HTTP snapshots remain authoritative, with polling as fallback. Guest order, payment and bill flows read scoped snapshots, and voice uses a bounded event feed with browser scheduling and tab coordination. Web Push stores subscriptions and delivery jobs, dispatches through a worker and displays through `sw.js`. [Snapshot controller](src/features/realtime/controller.ts) / [Realtime authorization](src/server/realtime/authorization.ts) / [Voice feed](src/server/voice/event-feed.ts) / [Push dispatcher](src/server/push/dispatcher.ts) / [Service worker](public/sw.js) |

## Pages and API inventory

Pages are `/` for the public home, `/q/[code]` for ordering, `/order/[id]` for tracking and payment, `/login` for owner sign-in, and `/dashboard` for owner operations. Route groups in `src/app/` organize layouts without changing URLs. Public and owner APIs generally return `{ data, error }` with private/no-store headers via `apiSuccess` and `apiFailure`. The payOS acknowledgement and liveness route use their own response shapes. [App routes](src/app) / [API helpers](src/server/security/api.ts)

Routes below are relative to the indicated prefix. Adjacent methods apply to the paths in the same code span.

| Prefix | Routes |
| --- | --- |
| `/api/public` | `GET /qr/[code], /menu, /orders/[id], /payments/[id], /table-sessions/[id]/receipt, /table-sessions/current/bill, /table-sessions/bill, /voice/events`. `POST /orders, /orders/[id]/request-cash-payment, /payments/[id]/renew, /table-sessions/verify, /table-sessions/authorize, /table-sessions/recovery`. The shorter bill route aliases the current bill handler. |
| `/api/owner` orders and reports | `GET /orders, /reports/daily-revenue, /takeaway/cash-orders, /takeaway/cash-orders/reconciliation`. `POST /orders/sync, /orders/[id]/ready, /orders/[id]/complete, /orders/[id]/cancel, /orders/[id]/confirm-cash-payment, /queue/claim-next, /takeaway/cash-orders/quote`. |
| `/api/owner` menu, tables and settings | `GET /menu, /menu/categories, /qr-codes, /tables, /table-sessions/[id]/bill, /table-sessions/[id]/receipt, /settings/ordering`. `POST /menu, /menu/categories, /menu/upload, /qr-codes, /qr-codes/[id]/rotate, /tables, /tables/[id]/sessions, /table-sessions/[id]/pin/reveal, /table-sessions/[id]/pin/rotate, /table-sessions/[id]/recover, /table-sessions/[id]/close-empty, /table-sessions/[id]/settle`. `PATCH /menu/[id], /menu/categories/[id], /tables/[id], /settings/ordering`. `DELETE /menu/[id], /menu/categories/[id], /tables/[id]`. |
| `/api/owner` auth and notification | `GET /auth/refresh, /push/config, /push/subscriptions/me`. `POST /realtime/authorization, /push/subscriptions, /push/test`. `PATCH /push/preferences`. `DELETE /push/subscriptions`. |
| `/api/internal` | `GET /menu-images/cleanup, /payments/reconcile, /push/health`. `POST /menu-images/cleanup, /payments/reconcile, /push/dispatch`. |
| `/api` | `GET /health`. `GET, POST /webhooks/payments/[provider]` implements payOS. |

## Database and trust boundaries

| Domain | Main relations and operations |
| --- | --- |
| Tenancy and guest scope | `stores`, `owner_members`, `dining_tables`, `qr_codes`, `table_sessions`, `guest_browser_contexts`, `guest_access`, `operation_requests`, `security_rate_buckets`. QR/session RPC families include `p2_execute`, `p2_pin_execute`, `p2_table_qr_execute` and the I01 recovery functions. |
| Catalog and prices | `menu_categories`, `menu_items`, `menu_item_options`, `menu_item_variants`, `menu_image_assets` and the `menu-images` Storage bucket. Menu RPC uses `p2_menu_execute`. |
| Orders and financial history | `orders`, `order_items`, `order_requests`, `order_events`, `ticket_counters`, `payment_intents`, `payment_webhook_inbox`, `payments`, `takeaway_cash_requests`, `payment_reconciliation_events`, `pickup_credentials`, `session_checkout_snapshots`, `session_settlements`, `session_receipts`. Services use the P3 order, P4 payment/pickup, P5 billing and R01 revenue functions. |
| Delivery | `outbox_events`, `realtime_outbox_archive`, `realtime_delivery_config`, `owner_push_subscriptions`, `push_events`, `push_notification_deliveries`. The private publisher, archive job and Push worker operate separately from order writes. |

- Owner API scope comes from verified `auth.getUser()` and `owner_members`, with store-bound checks in the DB. Page guards and API guards use distinct redirects/status semantics. [Owner verification](src/server/auth/verify-owner.ts) / [API owner guard](src/server/security/owner.ts) / [Foundation migration](supabase/migrations/20261023000100_foundation.sql)
- The guest browser uses an HttpOnly, SameSite cookie, Secure in production, plus scoped database grants. Server-side secret hashing and encrypted artifacts protect session PINs and pickup credentials. Mutation handlers use same-origin checks where applicable. RLS, RPC grants, database locks, idempotency keys and expected versions govern integrity and competing writes. [Guest request context](src/server/security/request-context.ts) / [API helpers](src/server/security/api.ts) / [Guest-access migration](supabase/migrations/20261023000300_table_sessions_guest_access.sql)
- Several later migrations replace RPC or trigger definitions and some check predecessor definitions before patching. Apply migrations in version order and verify both a fresh database and an upgrade from the deployed migration state when changing SQL. The local tests rely on the configured project ID and some refer to the container name directly. [Supabase config](supabase/config.toml) / [I02 migration](supabase/migrations/20261026000300_qr_quick_exclusive_i02.sql) / [DB integration test](tests/db/local-integration.test.ts)

## Local development and deployment

Use Node `22.13.1` and npm `10.9.2` from `.nvmrc` and `package.json`. Start Supabase with the checked-in configuration, then populate `.env.local` using `.env.example`. Local API is expected at `127.0.0.1:15421`, PostgreSQL at `15422`, and Next at `localhost:3000` by default. Use `npm run db:seed` for development fixtures when needed. `npm run dev` and `npm start` have owner bootstrap hooks. Dev starts the Push dispatcher alongside Next, while Docker runs the standalone server directly. [Development guide](DEVELOPMENT.md) / [Local dev script](scripts/dev-local.mjs) / [Bootstrap](scripts/bootstrap-owner.mjs) / [Env template](.env.example)

| Configuration | Ownership |
| --- | --- |
| Public build inputs | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, the canonical `APP_BASE_URL`, and the build-time CSP/HSTS controls. |
| Server inputs | `APP_ORIGIN`, `TRUST_PROXY_IP`, `SUPABASE_SERVICE_ROLE_KEY`, table session/PIN and pickup keyrings with active IDs, payOS credentials and payment return origin, reconciliation/job secrets, and optional bootstrap values. |
| Feature flags and Push | `OWNER_TAKEAWAY_CASH_ENABLED`, `OWNER_TAKEAWAY_QUICK_PIN_ENABLED`, `OWNER_REALTIME_ENABLED`, `SMART_VOICE_ENABLED`, `WEB_PUSH_ENABLED`, plus VAPID settings, Push encryption keyring and dispatcher secret. Realtime also requires DB delivery config and a running publisher. |

Docker builds a standalone image as a non-root user. The Compose app binds locally and joins `shared-proxy`, and the supplied Nginx vhost is an HTTP template for use with the operator's TLS configuration. Realtime scheduling lives under `supabase/operations/`. Vercel Cron uses `CRON_SECRET` for its GET calls. The separate worker container polls internal dispatch endpoints using `WEB_PUSH_DISPATCH_SECRET`. Build uses `next/font/google` and needs the font available to the build network. [Dockerfile](Dockerfile) / [Nginx template](nginx/phoviet.conf.example) / [Realtime jobs](supabase/operations/realtime_scheduler.sql) / [Vercel config](vercel.json) / [Push worker](scripts/push-dispatch-worker.mjs) / [Root layout](src/app/layout.tsx)

## Verification

All tests below used a temporary copy. The comparison restores `docs/contracts/` only, to separate missing contracts from test failures. The workspace kept its 236 original deletions.

| Check | Working tree copy | With contracts from `HEAD` |
| --- | --- | --- |
| `npm ci --no-audit --no-fund` | Passed, 454 packages installed | Same installed dependencies |
| `npm run lint` | Passed | Same application, lint ignores `docs/` |
| `npm run typecheck` | Failed with unresolved contracts | Passed |
| `npm run test:auth` | 76 passed, 4 suites failed to load | 90 passed across 16 files |
| Unit suite | 207 passed, 33 failed, 15 of 38 files failed | 311 passed, 1 failed across 38 files |
| UI suite | 329 passed, 20 failed, 24 of 55 files failed | 555 passed, 6 failed across 55 files |
| Docker builder | Failed at `COPY docs/contracts` | Linux `builder` target passed, including `next build` |
| Next production build | Direct build unrun after typecheck and Docker failed | First Windows run generated routes and standalone output, then exited with `SecurityFatalError` |
| Fresh local Supabase | Same 42 migrations | All 42 applied in order and SQL seed ran |
| `npm run test:db` | Unrun | 9 passed across 2 files |
| Integration suite | Unrun | 256 passed, 7 skipped. 37 files passed, 2 failed in setup and 1 was skipped |
| `npm run test:http` | Unrun | Failed during the Next build step. The script withheld subprocess details |
| `npm run test:realtime:browser` | Unrun | The local Next development server exited during setup, before any Chromium cases ran |
| `npm audit` / `npm audit --omit=dev` | 8 moderate / 1 moderate, zero high or critical in both | Same lockfile |

The integration suite's Storage hook timed out at 60 seconds and skipped its five cases. The Realtime HTTP snapshot suite stopped at Next.js `SecurityFatalError` and skipped one case. The external Web Push provider test was disabled by its opt-in flag. Realtime publisher, owner order reconciliation and order cancellation integration checks ran against local Supabase. Live payOS, live Push delivery, VPS/HTTPS settings and production throughput were outside the verification scope. [Storage suite](tests/integration/owner-storage.test.ts) / [Realtime HTTP suite](tests/integration/realtime/http-snapshot.test.ts) / [Live provider suite](tests/integration/push/live-provider.test.ts) / [Browser harness](tests/integration/realtime/browser-acceptance.mjs)

These commands reproduce the individual checks. The database, integration and browser suites need the isolated Supabase stack.

```powershell
npm run lint
npm run typecheck
npm run test:auth
npx vitest run --config tests/unit/vitest.config.mts
npx vitest run --config tests/ui/vitest.config.mts
npm run supabase:start
npm run test:db
npx vitest run --config tests/integration/vitest.config.mts
npm run build
npm run test:http
npm run test:realtime:browser
npm audit --omit=dev
```

Project docs at the root remain available as historical context. Several links in `DEVELOPMENT.md` point to deleted handoff/report files. The runtime contract, its fixtures and the latest SQL definitions are the most valuable references for a handoff. [Development guide](DEVELOPMENT.md) / [Package scripts](package.json) / [Integration configuration](tests/integration/vitest.config.mts)
