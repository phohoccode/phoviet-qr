# CLEAN CODE A02 — Codex server/API audit

## Scope and baseline

The supplied A02 brief and all A01 reports were read before edits. Work started from branch `main`, HEAD `beb2402`, with an existing uncommitted `README.md` change preserved. A dedicated branch `clean-code-a02-codex` was created; no reset, merge, push or commit was performed.

Current source inventory: 40 Next route handlers, 38 server TypeScript modules, and 34 SQL migrations. The route handlers are generally thin: parse/query or body, establish owner/guest context, call a server function, and map a domain error. The high-risk database operations remain behind RPC adapters and were not rewritten.

Reviewed hotspots: public QR/menu/ordering, exclusive session and recovery, owner table settlement/receipt, order queue/FIFO, payOS webhook/reconciliation, owner Ops Mode, daily revenue, Storage cleanup/projection, Realtime authorization/outbox and guest voice feed.

## Route inventory

The following is the route/method/caller/service inventory captured from the current HEAD. Input validation is performed by `readJson`/`validate` or the route's query parser; authorization is either `requireApiOwner`, the guest request context, or an internal Bearer secret.

| Path | Method(s) | Caller / boundary | Main server service |
|---|---|---|---|
| `/api/health` | GET | liveness | none |
| `/api/internal/menu-images/cleanup` | GET/POST | CRON or internal Bearer | `cleanupMenuImages` |
| `/api/internal/payments/reconcile` | GET/POST | CRON or internal Bearer | `reconcilePayments` |
| `/api/owner/auth/refresh` | GET | owner auth refresh | Supabase SSR |
| `/api/owner/menu` | GET/POST | owner; body/query schemas | `fetchOwnerMenu`, `createMenuItem` |
| `/api/owner/menu/[id]` | DELETE/PATCH | owner; origin/body | `archiveResource`, `updateMenuItem` |
| `/api/owner/menu/categories` | GET/POST | owner; body schema | `fetchCategories`, `createCategory` |
| `/api/owner/menu/categories/[id]` | DELETE/PATCH | owner; origin/body | `archiveResource`, `updateCategory` |
| `/api/owner/menu/upload` | POST | owner; multipart/size checks | `uploadMenuImage` |
| `/api/owner/orders` | GET | owner; query schema | `getOwnerOrders` |
| `/api/owner/orders/[id]/ready` | POST | owner; origin/body | `markOwnerOrderReady` |
| `/api/owner/orders/[id]/complete` | POST | owner; origin/body | `completeOwnerOrder` |
| `/api/owner/queue/claim-next` | POST | owner; origin/body | `claimNextOrder` |
| `/api/owner/qr-codes` | GET/POST | owner; body schema | `listManagedQrCodes`, `writeOwnerQr` |
| `/api/owner/qr-codes/[id]/rotate` | POST | owner; origin/body | `rotateOwnerQr` |
| `/api/owner/realtime/authorization` | POST | owner; same-origin/no query | `getOwnerRealtimeAuthorization` |
| `/api/owner/reports/daily-revenue` | GET | owner; date/channel schema | `getDailyRevenue` |
| `/api/owner/settings/ordering` | GET/PATCH | owner; origin/body | `getOrderingSettings`, `patchOrderingSettings` |
| `/api/owner/tables` | GET/POST | owner; query/body | `listManagedTables`, `createTable` |
| `/api/owner/tables/[id]` | DELETE/PATCH | owner; origin/body | `archiveResource`, `updateTable` |
| `/api/owner/tables/[id]/sessions` | POST | owner; origin/body | `openTableSession` |
| `/api/owner/table-sessions/[id]/bill` | GET | owner; no query | `getOwnerSessionBill` |
| `/api/owner/table-sessions/[id]/receipt` | GET | owner; no query | `getOwnerSessionReceipt` |
| `/api/owner/table-sessions/[id]/settle` | POST | owner; origin/body | `settleSession` |
| `/api/owner/table-sessions/[id]/recover` | POST | owner; origin/body | `recoverSession` |
| `/api/owner/table-sessions/[id]/pin/reveal` | POST | owner; origin/body | `revealTablePin` |
| `/api/owner/table-sessions/[id]/pin/rotate` | POST | owner; origin/body | `rotateTablePin` |
| `/api/public/menu` | GET | guest cookie/context; query schema | `fetchConditionalPublicMenu` |
| `/api/public/qr/[code]` | GET | guest cookie/context | `resolvePublicQr` |
| `/api/public/orders` | POST | guest cookie/context; body schema | `createCustomerOrder` |
| `/api/public/orders/[id]` | GET | guest cookie/context; query schema | `getTakeawayOrder`, `getGuestOrder` |
| `/api/public/payments/[id]` | GET | guest cookie/context | `getCustomerPayment` |
| `/api/public/table-sessions/authorize` | POST | guest cookie/context; body schema | `authorizeQuickSession` |
| `/api/public/table-sessions/verify` | POST | guest cookie/context; body schema | `verifyTableSession` |
| `/api/public/table-sessions/recovery` | POST | guest cookie/context; body schema | `createRecoveryChallenge` |
| `/api/public/table-sessions/current/bill` | GET | guest cookie/context; query schema | `getGuestSessionBill` |
| `/api/public/table-sessions/bill` | GET | compatibility alias | delegates to `current/bill` |
| `/api/public/table-sessions/[id]/receipt` | GET | guest cookie/context | `getGuestSessionReceipt` |
| `/api/public/voice/events` | GET | guest cookie/context; query schema | `getGuestVoiceEvents` |
| `/api/webhooks/payments/[provider]` | GET/POST | provider webhook; signed body | `receivePayosWebhook` |

Every route has a bounded response/error adapter. The exceptions are deliberate compatibility/operational paths: the public bill alias, liveness, and internal jobs. The audit selected only the two slices above; no route with payment, claim, settlement or FIFO atomic semantics was rewritten.

## Prioritized findings

| ID | Severity | Path:line | Finding and evidence | Action | Status |
|---|---|---|---|---|---|
| CC-A02-001 | P1 | `src/app/api/owner/realtime/authorization/route.ts:15-56` | Route performed transport checks, Supabase session retrieval, feature policy lookup, expiry validation, topic construction and DTO creation in one handler. This made the server boundary hard to characterize and reuse. | Extract one server authorization use case; preserve the route's auth and error adapter. | **FIXED** |
| CC-A02-002 | P1 | `src/app/api/internal/menu-images/cleanup/route.ts:13-18`; `src/server/payments/service.ts:179-206` | CRON and manual Bearer verification duplicated SHA-256/timing-safe comparison logic in unrelated modules. Drift could make internal jobs accept different credentials. | Add one server-only `verifyInternalBearerSecret` helper and delegate both routes/wrappers. | **FIXED** |
| CC-A02-003 | P1 | `src/server/menu/database.ts:9-28`, `src/server/qr/database.ts:9-27`, `src/server/orders/database.ts:31-57`, `src/server/pickup/service.ts:20-59` | Generic RPC adapters return `data.data as T` without output schemas. A malformed RPC projection can cross into a route as an apparently typed DTO. | Add schemas per vertical slice only when a stable response contract exists; do not introduce a universal unsafe parser. | **OPEN / DEFERRED** |
| CC-A02-004 | P1 | `src/server/payments/service.ts:30-264` | Payment creation, provider recovery, webhook ingestion, pickup issuance and reconciliation are intentionally coupled to preserve idempotency and uncertainty handling. A broad split would risk duplicate charges or credentials. | Characterize one operation at a time; no rewrite in A02. | **OPEN / DEFERRED** |
| CC-A02-005 | P1 | `src/server/table-sessions/billing.ts:15-66` and applied SQL RPCs | Settlement/close checks and bill/receipt validation depend on atomic RPC state transitions. Moving pieces between requests would break lock/version invariants. | Keep orchestration around one RPC; only add typed response schemas in a later approved slice. | **OPEN / DEFERRED** |
| CC-A02-006 | P2 | `src/server/voice/event-feed.ts:1-286` | Voice feed combines encrypted cursors, principal derivation, guest scope authorization, DB outbox reads and projection. It is large but security-sensitive. | Add characterization tests and split pure cursor/projection helpers before changing runtime flow. | **OPEN / DEFERRED** |
| CC-A02-007 | P2 | `src/app/api/owner/menu/route.ts:8-18` and related menu routes | `after()` cleanup is a framework side effect attached to a read route. It is intentionally best-effort and currently has no user-visible contract. | Leave unchanged; any scheduler/cleanup change requires operational evidence. | **OPEN / DEFERRED** |
| CC-A02-008 | P2 | `src/server/security/database.ts:9-25`, `src/server/qr/database.ts:9-27` | RPC error mapping is repeated per domain because each domain has different allowed codes/details and HTTP semantics. A shared mapper could leak codes or alter frozen statuses. | Keep domain-specific maps; consider a typed common primitive only with contract tests. | **OPEN / DEFERRED** |
| CC-A02-009 | P2 | `src/app/api/public/menu/route.ts:11-31`, `src/app/api/public/orders/route.ts:10-26` | Public routes correctly handle cookies, ETags, `after()` provider provisioning and trace/error wrappers; these are not transport-only in the narrowest sense but moving them would change caching or uncertain-payment behavior. | Characterize first; no unnecessary abstraction. | **OPEN / DEFERRED** |
| CC-A02-010 | P2 | `tests/auth/realtime-authorization.test.ts`, `tests/integration/payments/http-smoke.mjs` | Existing tests cover the selected vertical slices, but there is no single API matrix command for every route's auth, cross-store, stale-version and replay cases. | Keep route-specific suites and document a guarded matrix in a later CI batch. | **OPEN** |

## Selected A02 slices

1. **Owner Realtime authorization:** route-to-service responsibility seam; existing route characterization tests cover enabled, disabled, guest, origin/query, mismatched and expired session cases.
2. **Internal Bearer authentication:** common helper for CRON and manual reconcile/cleanup routes; existing secret tests plus payment HTTP smoke cover 401/200 behavior.

## Deliberately deferred

Payment/payOS, QR Quick/exclusive claim, FIFO, settlement/receipt SQL, generic RPC response schemas, voice-feed decomposition, Storage ACL, migrations and production infrastructure were audited but not rewritten. No new migration is required for the selected slices.
