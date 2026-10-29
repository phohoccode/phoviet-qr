# API Performance P01 — call graph and inventory

## Boundary model

The common browser path is `React mount/event -> browser adapter (menuRequest) -> Next route -> origin/auth/validation -> server service -> service-role Supabase RPC/PostgREST/Storage -> PostgreSQL transaction/RLS/guards -> ApiResponse -> UI state`. Private reads use `cache: no-store`; only the public menu adapter uses `no-cache` revalidation. Realtime carries an authorized hint, then `SnapshotController` performs an authorized GET snapshot; hint payloads do not become authority.

## Affected ordering path

Before the fix, entering settings mounted three independent reads:

`OwnerShell -> useOwnerDashboardData(activeTab=settings) -> fetchOrderingSettings -> GET /api/owner/settings/ordering -> requireApiOwner -> p6_ordering_execute(get) -> p6_ordering_view -> OrderingSettingsView`

in parallel with:

`StoreAdmissionControlCard -> useStoreAdmission -> fetchOrderingSettings -> same route/RPC`

and:

`TableOrderingModeCard -> useTableOrderingMode -> fetchOrderingSettings -> same route/RPC`.

After the fix:

`OwnerShell -> useOwnerDashboardData -> one fetchOrderingSettings promise -> GET/RPC -> orderingSettings snapshot -> both cards`. A mutation still uses `PATCH` and only a 409 recovery performs an explicit fresh GET. Each browser entry measured one GET 200.

Auth boundary: `requireApiOwner` derives the authenticated user and store membership; the client never selects an owner/store. PATCH keeps exact-origin checking, strict input validation, CAS `expectedVersion`, `requestId` and server-side risk acknowledgment rules.

## Critical user journeys (static call graph)

| # | Trigger and UI | HTTP path(s) | Server/RPC or provider | Auth/scope | Initial request shape | Severity |
|---:|---|---|---|---|---|---|
| 1 | Guest scans table QR | `GET /api/public/qr/{code}` | `p2_execute(resolve)` / I02 resolution | Guest capability derived server-side | one resolution GET | P0 correctness |
| 2 | Guest loads menu | `GET /api/public/menu?qrCode=` | `p2_menu_execute(snapshot)` | Public QR/store scope | one menu snapshot | P1 |
| 3 | PIN verification | `POST /api/public/table-sessions/verify` | `p2_pin_execute` / session access | Guest grant + rate limit | one command POST | P0 |
| 4 | QR Quick authorization | `POST /api/public/table-sessions/authorize` | `i02_entry_resolve` | server location/admission checks | one command POST | P0 |
| 5 | Guest opens current bill | `GET /api/public/table-sessions/current/bill` | `p5_session_execute` | guest proof/session | one authorized GET | P0 |
| 6 | Guest submits dine-in order | `POST /api/public/orders` | `p3_order_execute` | guest capability, FIFO/idempotency | one command POST | P0 |
| 7 | Guest loads order tracking | `GET /api/public/orders/{id}` | `p3_order_execute` view path | order/guest scope | one GET plus realtime hints | P0 |
| 8 | Guest adds a round | `POST /api/public/orders` | `p3_order_execute(create)` | same session, new idempotency key for a new round | one command POST | P0 |
| 9 | Takeaway checkout | `POST /api/public/orders` | `p4_checkout` | public admission/price snapshot | one command POST | P0 payment |
| 10 | Payment status | `GET /api/public/payments/{id}` | payment instruction projection | guest intent scope | bounded polling | P0 payment |
| 11 | Payment renewal | `POST /api/public/payments/{id}/renew` | `p4_renew_payment` | guest grant, old intent lock | one idempotent POST | P0 payment |
| 12 | Payment webhook | `POST /api/webhooks/payments/{provider}` | signature verify -> `p4_ingest`/`p4_process` | provider signature | provider retry | P0 payment |
| 13 | Owner dashboard orders | `GET /api/owner/orders` | `p3_owner_orders_execute` | owner/store | cursor-filtered GET | P0 |
| 14 | Owner claims FIFO | `POST /api/owner/queue/claim-next` | owner-order RPC claim | owner/store/lock | idempotent command | P0 FIFO |
| 15 | Owner updates order | `POST /api/owner/orders/{id}/ready` | `p3_owner_orders_execute` | owner/store/CAS | command POST | P0 |
| 16 | Owner completes order | `POST /api/owner/orders/{id}/complete` | pickup/payment gate RPC | owner/store/CAS | command POST | P0 |
| 17 | Owner table list | `GET /api/owner/tables` | `p2_table_qr_execute(list)` | owner/store | one snapshot GET | P1 |
| 18 | Owner QR list | `GET /api/owner/qr-codes` | `p2_table_qr_execute(list)` | owner/store | one snapshot GET | P1 |
| 19 | Owner opens table session | `POST /api/owner/tables/{id}/sessions` | `p2_execute(open)` | owner/store/lock | idempotent command | P0 session |
| 20 | Owner table detail/bill | `GET /api/owner/table-sessions/{id}/bill` | `p5_session_execute` | owner/store/session | one GET, scoped scheduler | P0 financial |
| 21 | Owner closes empty | `POST /api/owner/table-sessions/{id}/close-empty` | `p5_session_lifecycle_execute` | owner/store/CAS | idempotent command | P0 session |
| 22 | Owner settles bill | `POST /api/owner/table-sessions/{id}/settle` | `p5_session_execute` settlement | owner/store/bill CAS | command POST | P0 financial |
| 23 | Owner reveals/rotates PIN | `POST .../pin/reveal`, `POST .../pin/rotate` | `p2_pin_execute` | owner/store/session | command POST | P0 security |
| 24 | Owner daily revenue | `GET /api/owner/reports/daily-revenue` | `r01_owner_daily_revenue` | owner/store/date | one report GET | P1 financial |
| 25 | Owner ordering settings | `GET/PATCH /api/owner/settings/ordering` | `p6_ordering_execute` | owner/store/CAS | **GET 1 after fix** | P1 fixed |
| 26 | Owner menu snapshot | `GET /api/owner/menu` | `p2_menu_execute(snapshot)` | owner/store | one snapshot GET | P1 |
| 27 | Owner category/item mutation | `POST/PATCH/DELETE /api/owner/menu...` | `p2_menu_execute` | owner/store/idempotency | command request | P1 |
| 28 | Owner image upload | `POST /api/owner/menu/upload` | Storage upload + cleanup RPC | owner/store | multipart POST | P1 |
| 29 | Realtime owner authorization | `POST /api/owner/realtime/authorization` | policy config + rate RPC | owner/store | one auth POST per join | P1 |
| 30 | Realtime hint refresh | authorized snapshot route for current view | `SnapshotController` + route/RPC | owner or guest scope | coalesced GET | P0/P1 |
| 31 | Guest voice events | `GET /api/public/voice/events` | outbox projection | guest capability | cursor GET/poll | P1 |
| 32 | Receipt owner/guest | owner/public receipt GET | receipt RPC/read guard | session/order capability | one scoped GET | P0 privacy |
| 33 | Recovery challenge | `POST /api/public/table-sessions/recovery` | `i01_recovery_execute` | guest challenge/rate | one command POST | P0 security |
| 34 | Internal payment reconcile | `POST /api/internal/payments/reconcile` | payment reconcile service/RPC | cron secret | bounded job | P0 payment |
| 35 | Internal image cleanup | `POST /api/internal/menu-images/cleanup` | storage cleanup RPC | cron secret | bounded job | P1 |

## Complete App Router route inventory

42 route files expose 53 method routes. See the [AST inventory](evidence/API_PERFORMANCE_P01_INVENTORY.json) for imports, calls, migration functions and static-analysis limits.

| Route | Methods | Source |
|---|---|---|
| `/api/health` | GET | `src/app/api/health/route.ts` |
| `/api/internal/menu-images/cleanup` | GET, POST | `src/app/api/internal/menu-images/cleanup/route.ts` |
| `/api/internal/payments/reconcile` | GET, POST | `src/app/api/internal/payments/reconcile/route.ts` |
| `/api/owner/auth/refresh` | GET | `src/app/api/owner/auth/refresh/route.ts` |
| `/api/owner/menu` | GET, POST | `src/app/api/owner/menu/route.ts` |
| `/api/owner/menu/{id}` | PATCH, DELETE | `src/app/api/owner/menu/[id]/route.ts` |
| `/api/owner/menu/categories` | GET, POST | `src/app/api/owner/menu/categories/route.ts` |
| `/api/owner/menu/categories/{id}` | PATCH, DELETE | `src/app/api/owner/menu/categories/[id]/route.ts` |
| `/api/owner/menu/upload` | POST | `src/app/api/owner/menu/upload/route.ts` |
| `/api/owner/orders` | GET | `src/app/api/owner/orders/route.ts` |
| `/api/owner/orders/{id}/ready` | POST | `src/app/api/owner/orders/[id]/ready/route.ts` |
| `/api/owner/orders/{id}/complete` | POST | `src/app/api/owner/orders/[id]/complete/route.ts` |
| `/api/owner/qr-codes` | GET, POST | `src/app/api/owner/qr-codes/route.ts` |
| `/api/owner/qr-codes/{id}/rotate` | POST | `src/app/api/owner/qr-codes/[id]/rotate/route.ts` |
| `/api/owner/queue/claim-next` | POST | `src/app/api/owner/queue/claim-next/route.ts` |
| `/api/owner/realtime/authorization` | POST | `src/app/api/owner/realtime/authorization/route.ts` |
| `/api/owner/reports/daily-revenue` | GET | `src/app/api/owner/reports/daily-revenue/route.ts` |
| `/api/owner/settings/ordering` | GET, PATCH | `src/app/api/owner/settings/ordering/route.ts` |
| `/api/owner/tables` | GET, POST | `src/app/api/owner/tables/route.ts` |
| `/api/owner/tables/{id}` | PATCH, DELETE | `src/app/api/owner/tables/[id]/route.ts` |
| `/api/owner/tables/{id}/sessions` | POST | `src/app/api/owner/tables/[id]/sessions/route.ts` |
| `/api/owner/table-sessions/{id}/bill` | GET | `src/app/api/owner/table-sessions/[id]/bill/route.ts` |
| `/api/owner/table-sessions/{id}/close-empty` | POST | `src/app/api/owner/table-sessions/[id]/close-empty/route.ts` |
| `/api/owner/table-sessions/{id}/pin/reveal` | POST | `src/app/api/owner/table-sessions/[id]/pin/reveal/route.ts` |
| `/api/owner/table-sessions/{id}/pin/rotate` | POST | `src/app/api/owner/table-sessions/[id]/pin/rotate/route.ts` |
| `/api/owner/table-sessions/{id}/receipt` | GET | `src/app/api/owner/table-sessions/[id]/receipt/route.ts` |
| `/api/owner/table-sessions/{id}/recover` | POST | `src/app/api/owner/table-sessions/[id]/recover/route.ts` |
| `/api/owner/table-sessions/{id}/settle` | POST | `src/app/api/owner/table-sessions/[id]/settle/route.ts` |
| `/api/public/menu` | GET | `src/app/api/public/menu/route.ts` |
| `/api/public/orders` | POST | `src/app/api/public/orders/route.ts` |
| `/api/public/orders/{id}` | GET | `src/app/api/public/orders/[id]/route.ts` |
| `/api/public/payments/{id}` | GET | `src/app/api/public/payments/[id]/route.ts` |
| `/api/public/payments/{id}/renew` | POST | `src/app/api/public/payments/[id]/renew/route.ts` |
| `/api/public/qr/{code}` | GET | `src/app/api/public/qr/[code]/route.ts` |
| `/api/public/table-sessions/authorize` | POST | `src/app/api/public/table-sessions/authorize/route.ts` |
| `/api/public/table-sessions/verify` | POST | `src/app/api/public/table-sessions/verify/route.ts` |
| `/api/public/table-sessions/current/bill` | GET | `src/app/api/public/table-sessions/current/bill/route.ts` |
| `/api/public/table-sessions/bill` | GET (re-export of current/bill) | `src/app/api/public/table-sessions/bill/route.ts` |
| `/api/public/table-sessions/{id}/receipt` | GET | `src/app/api/public/table-sessions/[id]/receipt/route.ts` |
| `/api/public/table-sessions/recovery` | POST | `src/app/api/public/table-sessions/recovery/route.ts` |
| `/api/public/voice/events` | GET | `src/app/api/public/voice/events/route.ts` |
| `/api/webhooks/payments/{provider}` | GET, POST | `src/app/api/webhooks/payments/[provider]/route.ts` |

The synchronous health GET and compatibility bill GET re-export were checked directly. The updated AST inventory includes 279 TS/TSX files, 171 effect/timer/listener/subscription entrypoints, 37 migrations and 89 SQL function names including six renamed wrapper bases. The [live local catalog](evidence/API_PERFORMANCE_P01_DB_AUDIT.json) independently contains the same 89 public functions, 45 RLS tables and 18 policies across public/realtime/storage. Static calls and import reachability are an over-approximation, not runtime invocation counts.

## Realtime and polling inventory

- `useAuthorizedSnapshot` creates one `SnapshotController` per hook instance/scope; this is not a global shared cache across equal scope strings. It aborts on unmount, coalesces hints, and polls with bounded backoff when transport is unavailable.
- Owner transport authorizes a private topic via `/api/owner/realtime/authorization`, then sends only hints; the HTTP snapshot remains authoritative.
- Guest voice polling uses a 12-second interval only after opt-in and a scoped cursor; speech leadership prevents multiple active speakers. Visibility/online checks and scheduler limits are audited separately from the ordinary snapshot controller.
- Payment instruction, active order, QR countdown and report hooks have explicit cleanup paths. Hosted reconnect churn remains unmeasured. The local production-controller/private-WS matrix measures one settings snapshot scope per client at 1/5/20/50; see [request/min windows and limits](API_PERFORMANCE_P01_BEFORE_AFTER.md). It does not establish total dashboard traffic or sustained hosted capacity.

## Runtime and SQL boundaries by subsystem

| Path | Browser entry and trigger | Server chain / minimum IO | Scope, invalidation and limit |
|---|---|---|---|
| Owner reads | `features/owner/api-client.ts` through `menuRequest`; mount, filter, explicit refresh or authorized hint | `requireApiOwner -> Auth getUser -> owner_members RLS select -> service RPC` | All owner private reads no-store; one browser request can include Auth + membership + one or more RPCs |
| Table snapshot | `use-owner-dashboard-data.ts:95`; Tables/Settings mount, safety/fallback poll | `listManagedTables -> p2_table_qr_execute(tables) -> p2_execute(owner_claims)` sequentially | Two business RPCs per HTTP GET, plus owner auth; retain for now because ownership authority and projections differ |
| Menu management | `menu/use-owner-menu-data.ts:19` mount/manual/conflict refresh | Parallel `/owner/menu` and `/owner/menu/categories`, each independently authorized | Owner menu already includes categories; equality/inactive semantics must be measured before eliminating category GET |
| Guest QR/menu | `CustomerQRContainer -> createCartStore/usePresentationCart`, initial hydration and cart refresh | `/public/qr -> p2_execute -> i02_entry_resolve/base`; `/public/menu -> p2_menu_execute(public)` | Guest cookie and QR scope; menu 304 still executes auth/QR/rate checks; Vary Cookie, private no-cache |
| New/additional order | cart submit -> `submitCustomerOrder` | `/public/orders -> createDineInOrder -> p3_order_execute(create)` or takeaway checkout | One command with stable key on ambiguous retry; additional rounds create new scoped orders, no `POST /orders/{id}` route |
| Queue | `orders/use-owner-orders-query.ts:137` | `/owner/orders -> p3_owner_orders_execute(list)` | Filtered/keyset max 100; independent detail lookup. FIFO claim serializes store/head and does not skip a locked oldest order |
| Session bill | `use-owner-table-bill`, `useCustomerTableBill` | `/owner/table-sessions/{id}/bill` or `/public/table-sessions/current/bill -> p5_session_execute` wrappers | Store/session/grant rechecked; 6s fallback minimum, no-store; paid receipt uses distinct frozen projection |
| Session lifecycle | explicit owner close-empty/settle/close | lifecycle RPC / `p5_session_execute -> i02_close_session` | CAS, billVersion, paid status and explicit close remain authority; opening a new session never transfers old receipt access |
| Payments | `use-takeaway-payment` and order tracking snapshots | checkout -> `p4_checkout`; provision -> payOS signed create -> finalize; webhook verify -> `p4_ingest -> p4_process`; bounded reconcile | Pending payment has no preparation ticket. Callback is not payment evidence. Provider calls only in explicit commands/jobs |
| Pickup | owner ready/complete form | `pickup/service -> p4_pickup_execute`; quick owner PIN verified server-side if ENV enabled | Same request key, code hash/encrypted artifact, actor throttle, paid/ready gates. PIN never in audit artifact |
| Revenue | `reports/use-daily-revenue-report.ts` and date/channel controls | `/owner/reports/daily-revenue -> r01_owner_daily_revenue` | Business timezone, captured settlement/payment source, immutable category snapshots; CSV escapes formulas |
| Images | explicit upload, deferred cleanup | image prepare -> upload route -> sharp validation -> Storage -> registration; cleanup jobs bounded | 5 MiB limit; scope prefix; cleanup never deletes a referenced image. No running local Storage provider was assumed |
| Owner Realtime | shared `OwnerHintTransport` per JS tab; one socket for listeners | POST authorization -> private `owner:{store}` channel; hint -> controller -> authorized HTTP | Reauthorize <=60s, backoff/jitter for reconnect, 200ms hint debounce, dedupe 512 keys/120s, 30s live safety, 6s fallback |
| Voice | opt-in, single speech leader, hint + authorized projection | guest feed is an authorized cursor GET; owner voice listens to shared transport and fetches scoped authority | Queue cap/batch/TTL are not relaxed; no order data is trusted directly from a broadcast |
| SSR / jobs / proxy | owner page Server Component, auth server actions, internal cron routes | private owner verification; optional dynamic server instrumentation imports; Docker standalone + health | No service worker, axios or Zalo Mini App runtime found. Nginx file is an example, not evidence of deployed settings/jobs |

The inventory's `callers`, `records.browserRequests`, `entrypoints`, `dynamicImports`, `serverActions`, `routes.dependencies` and `routes.io` provide file/line detail. SQL catalog `nested_public_references` lists lexical current function calls. Trigger calls, dynamic SQL and migration text rewrites remain explicit gaps in exact nested invocation counts; a single outer EXPLAIN does not resolve them.
