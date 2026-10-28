# CLEAN ARCH B01 - Full source audit

## Scope and method

Target: main, HEAD 27ce98b; Node 22.13.1, npm 10.9.2, Next 16.4.2, React 19.3.1, TypeScript 5.9.3, Vitest 5.0.5. The initial dirty worktree included FIX01/FIX02 contracts, API/migration, source and tests; these were preserved. No AGENTS.md was found in the workspace inventory. No subagent was delegated this task.

All **277 current src TS/TSX files** were parsed with the TypeScript AST: 83 TSX, 194 TS. Initial worktree: 240 files (83 TSX/157 TS). Every file and its metrics/imports/adapter calls is in `evidence/CLEAN_ARCH_B01_SOURCE_INVENTORY.json`; ownership is in `evidence/CLEAN_ARCH_B01_FEATURE_COVERAGE.json`. This is a complete structural scan plus semantic review by feature/boundary, not a claim of manual line-by-line review of every file.

Branch count means if/ternary/case/logical/nullish syntax, not cyclomatic complexity. Import scanning includes local static imports/re-exports and literal dynamic imports; excludes explicit type-only edges and external packages. Client scanning stops at Next use-server action boundaries. Current results: **0 detected runtime import cycles; 0 client-to-server-only import paths; 0 detected as-any/as-unknown-as assertion patterns**. Computed imports/arbitrary runtime behavior remain outside that static proof. No new suppressions or dependencies were added.

| Ownership group | Files |
|---|---:|
| `src/app/` | 48 |
| `src/components/customer/` | 42 |
| `src/components/owner/` | 80 |
| `src/components/voice/` | 5 |
| `src/components/realtime/` | 4 |
| `src/components/home/` | 6 |
| `src/components/shared/` | 1 |
| `src/features/` | 27 |
| `src/lib/` | 16 |
| `src/server/` | 42 |
| `src/types/` | 4 |
| `src entrypoints` | 2 |

## Feature coverage and ownership decisions

| Area | Sources/boundaries reviewed | Decision and evidence |
|---|---|---|
| Customer QR/PIN/Quick/GPS | CustomerQRContainer, entry hook, cart store, customer adapter, QR/session services | Extract entry and active-order orchestration. Keep location/policy/grant/claim authority on server/DB. I02 browser covers no preclaim, one winner, holder refresh/additional order, B denial and GPS. |
| Menu/options/cart | ItemDetailSheet, EditCartItemDialog, CartSheet, features/cart domain/store/storage | Existing domain owns quantity/options/price/persistence and deduped refresh. Retain short JSX mapping and direct facade callbacks. Unit/UI and real menu/order integration cover variants and reconciliation. |
| Checkout/payments | PreCheckoutReview, useDineInCheckout, payment/QR panels, order adapters, payment service/gateway | Extract recovery assistance, projection/instruction polling and countdown. Keep immutable order command and paid authority on server. Payment UI/HTTP replays and ledger checks; no live payOS claim. |
| Tables/PIN/QR/billing | TableManagementView, bill sheet, session/QR/editor dialogs, lifecycle/PIN/recovery/billing services | Split commands, reads, recovery, lifecycle, checkout, PIN and close; pure bill selector. Preserve server eligibility/version/financial checks. Lifecycle browser UI1-UI10, I02 and DB integration. |
| Queue/pickup | OwnerOrdersView, query/action hooks, pickup dialog, owner services | Separate snapshots/filter/detail/pagination from FIFO mutations and verification. Preserve generation/abort/version guards; no client-side FIFO authority. Full UI/integration and payment/pickup HTTP. |
| Owner menu/storage | menu list/form/category, adapters, prepareMenuImage and server storage | Split draft/image/save/read/commands. Ignore superseded uploads. Client size feedback never replaces server MIME/decode/path/owner checks, reservation or cleanup. Real upload browser passes. |
| Settings/dashboard | OwnerShell, admission/mode/QR cards and ordering service | Remove inline API orchestration and duplicate initial table/QR reads; preserve risk acknowledgment, policy snapshots, CAS/409 and ambiguous channel payload replay. Baseline payment-health simulation is debt B01-020. |
| Reports/CSV | report hook, date/CSV helpers, view adapter and server daily-revenue wrapper | Extract read lifecycle only. Restore hidden warning. Preserve paid_at/settled_at authority, Vietnam date, category/refund limits and CSV. Report DB/UI/browser evidence. |
| Realtime | controller, authorized snapshot hook, owner transport, authorization/outbox/policy | Existing transport/controller is appropriate: abort/stop, dedup, authorized GET after hints, online/visibility and fallback. Hints never become authoritative orders. Stale browser fixture is B01-021. |
| Voice/a11y | runtime, guest-runtime, scheduler, leader, selectors, speech and facade | Preserve feature-runtime ownership, gesture permission, leadership and guest polling. UI calls facade. Voice unit/UI suites included; no manual screen-reader certification claimed. |
| API/auth/receipts | 41 route AST records, security api/owner/request-context, auth actions, services/validators | Routes already delegate auth/validation/domain work. Preserve private/no-store errors, HttpOnly cookie, owner scope, receipt expiry/revocation and RPC authority. use-server auth action is intentional. No broad backend rewrite justified. |
| Shared/home/app/types | layouts, home, types, formats, config/validators | Preserve routes/design/theme/fonts/mobile. No secret moved into client graph. Build/static checks pass. Avoid extracting simple presentation based only on size. |

## Findings

Locations are current anchors for the baseline inline responsibility. Severity reflects impact/refactor priority; no P0 was found. Each row names evidence, impact/root cause, layer/action, invariant, regression/risk and status.

| ID | Severity | Path:line and evidence | Impact / root cause | Target layer / action | Invariant | Test / risk | Status |
|---|---|---|---|---|---|---|---|
| B01-001 | P1 | `src/components/owner/tables/TableManagementView.tsx:121`; 1669 baseline lines with CRUD/read/recovery/lifecycle | Stale actions hard to isolate; unrelated workflows combined | Focused lifecycle/bill/command/recovery hooks + existing table VM | 409/refetch, paid occupied, server eligibility | lifecycle UI1-UI10 + integration; High | Refactored/verified |
| B01-002 | P1 | `src/components/owner/tables/TableBillSettlementSheet.tsx:52`; settlement/PIN/close previously inline | Financial retry/version coupling to dialog | Checkout/PIN/close hooks + pure bill selector | Same payment intent/version, explicit close | Hook retry/409/selector + lifecycle browser; High | Refactored/verified |
| B01-003 | P1 | `src/components/owner/menu/OwnerMenuItemForm.tsx:1`; 1324 baseline lines | Draft/upload/save hard to test; mixed responsibilities | Draft/image/save hooks + existing pure form model | Same variants/options/validation/payload | Menu tests + real create/edit/upload; Medium | Refactored/verified |
| B01-004 | P1 | `src/components/owner/menu/use-owner-menu-item-image.ts:45`; awaited upload previously unconditional | A response overwrites B/removal; missing identity guard | Image hook; invalidate sequence on item/file/removal/unmount | Server upload rules unchanged | Late upload/item switch/removal/type tests; Medium | Narrow race fix verified |
| B01-005 | P2 | `src/components/customer/order/use-active-order-sync.ts:1`; inline poll/subscription | Duplicate reads/late writes; lifecycle coupled to page | Sync hook and pure summary mapper; dedup/abort/unsubscribe | Same authorized GET/label priority | Mapper + focus/dedup/abort/cleanup tests, I02; Medium | Refactored/verified |
| B01-006 | P2 | `src/components/customer/use-customer-table-entry.ts:1`; inline PIN/GPS handlers | Entry state hard to isolate | Entry hook owns events/errors; server grants remain | Quick/PIN/GPS/holder authority | I02 PIN/GPS/claim cases; High | Refactored/verified |
| B01-007 | P2 | `src/components/customer/cart/use-table-recovery-assistance.ts:1`; inline challenge/copy | Timer can outlive review; recovery mixed with checkout | Assistance hook and timer cleanup | Checkout/order command unchanged | Customer UI + I02 recovery isolation; Low | Refactored/verified |
| B01-008 | P2 | `src/components/owner/menu/use-owner-menu-data.ts:1`; duplicate mount/manual reads | Stale competing responses; repeated fetch logic | One generation-guarded read; pure menu filter | Same data/errors/category search | Menu tests/browser; Medium | Refactored/verified |
| B01-009 | P1 | `src/components/owner/orders/use-owner-orders-query.ts:1`; inline queue and FIFO actions | Selection/filter races hard to trace | Query/action/pickup hooks; preserve guards/intents | Atomic FIFO and payment gates on server | Full UI/integration, HTTP, Realtime browser; High | Refactored/verified |
| B01-010 | P2 | `src/components/owner/reports/use-daily-revenue-report.ts:1`; inline read effect | Date/channel orchestration mixed with chart JSX | Guarded query hook | Financial totals remain API projections | 21 report UI cases, 3 DB tests, owner browser; Medium | Refactored/verified |
| B01-011 | P1 | `src/components/owner/reports/DailyRevenueReconciliationBanner.tsx:23`; HEAD second unconditional return-null | Every warning hidden; unreachable JSX | Remove only unconditional return | No accounting/totals/schema change | 3 original failing assertions now pass; full UI 466; Low | Separate baseline fix verified |
| B01-012 | P2 | `src/components/owner/use-owner-dashboard-data.ts:72`; startup + snapshot both read tables/QR | Overfetch/competing snapshots; duplicate paths | One authorized scheduler; separate settings read; cleaned dwell timer | Same actions/loading and server snapshots | Hook single-path + owner/lifecycle browsers; Medium | Refactored/verified |
| B01-013 | P2 | `src/components/owner/qr/use-qr-output.ts:1`; table/takeaway duplicate export/timers | Output after close and duplicated logic | Shared output hook + public QR selector; cleanup/stale guard | Same publicUrl/SVG/PNG/print delay | Unmount print/copy test + QR browser; Low | Refactored/verified |
| B01-014 | P1 | `src/components/owner/tables/use-table-qr.ts:1`; rotation completion unguarded | Old response updates a newly selected table | QR hook generation invalidation | Same rotate/CAS/retry/occupied gate | Late-rotation hook test; Medium | Narrow race fix verified |
| B01-015 | P1 | `src/components/owner/tables/use-owner-session-pin.ts:1`; old PIN scoped only to dialog lifetime | Old credential can appear after session switch | Ephemeral scoped PIN hook; pure formatter; cleanup | No browser PIN storage or TTL change | Late-reveal test, PIN tests, lifecycle UI8/UI9; High | Refactored/verified |
| B01-016 | P2 | `src/components/owner/settings/use-store-admission.ts:31`; inline settings mutation | CAS/risk/retry UX coupled to card | Admission and mode hooks; exact channel retry payload | No optimistic authority or policy change | Ambiguous retry/409 hooks + I02 settings; High | Refactored/verified |
| B01-017 | P2 | `src/components/owner/menu/use-owner-category-form.ts:1`, `tables/use-table-editor.ts:1`, `orders/use-pickup-verification.ts:1` | Form workflows still mixed with dialogs | Per-form hooks + shared close animation | Same errors/IDs/focus/Escape/callbacks | Full UI, real table/category create, pickup HTTP; Medium | Refactored/verified |
| B01-018 | P2 | `src/components/customer/payment/use-takeaway-payment.ts:1`; inline projections/polling | Scheduler and instruction lifecycle hard to trace | Payment synchronization hook; parent/local scheduler and intent scope | Browser never marks paid | Parent scheduler/no-paid + abort tests, payment HTTP; High | Refactored/verified |
| B01-019 | P2 | `src/components/customer/payment/use-payment-qr-presentation.ts:28`; expiry effect depended on new callbacks | Repeated rechecks per deadline; identity coupled to interval | Callback ref, once/deadline notification, cleanup; pure QR mapper | Timer requests server check only | Fake-clock expiry-once regression + payment UI; Medium | Narrow lifecycle fix verified |
| B01-020 | P2 | `src/components/owner/settings/VietQrPaymentSettingsCard.tsx:53`; 700ms timeout only | Owner may infer health without a probe; baseline simulation | Future authenticated health endpoint; do not invent success | No payment/provider/secret change | Source + existing metadata UI tests; Product/ops | Deferred: health API/product scope |
| B01-021 | P2 | `tests/integration/realtime/browser-acceptance.mjs:248`; B orders again; paid session auto-reopened | Suite fails despite correct server denial; stale fixture | Test only: A fallback, B denial, explicit paid close/receipt, preclaim denial, fresh joined measurement baseline | Strengthen exclusive/paid-not-vacant contract | Original failure JSON/log + corrected browser; Low | Corrected; 12/12 final browser cases PASS |
| B01-022 | P2 | `src/components/owner/tables/use-owner-table-bill.ts:57`; independent manual GET | Late manual result races polling/selection | Reuse scoped scheduler; generation-protected loading and version merge | Same bill/settlement APIs | Real hook scheduler/newer snapshot + lifecycle rerun; Medium | Refactored; final source gates and lifecycle rerun PASS |

## Retained code and debt

### Owner session refresh: when and how

Current source creates a session with a fixed 24-hour code deadline (`supabase/migrations/20261024000900_six_digit_table_pin.sql:186`). Guest grants are capped by that deadline and a separate 12-hour lifetime. Reloading owner data or rotating the PIN does not move the session deadline. A guest grant/cookie problem can require authorized recovery; it is distinct from opening a new table session.

For an expired empty session, the owner uses Tables -> End expired session -> confirm -> Open session. With outstanding orders or unpaid money, complete the orders and settlement first, explicitly release/close when guests leave, then open a fresh session. Paid is still occupied until explicit close. If another tab changed the session, the server rejects stale versions and the UI refetches. Lifecycle browser UI1-UI10 exercises these cases against the local backend; this is not evidence that the hosted deployment has the same migration/UI version.

Short JSX maps/conditions, status labels, field toggles and direct facade callbacks remain local. PreCheckoutReview is still 935 lines because most of it renders mutually exclusive states; it has no async function or adapter call. A local retry countdown already cleans its interval. Splitting each branch/100 lines would add indirection without removing a workflow.

Generic client transport validates the envelope/status and uses typed DTOs; business/security response validation remains on server services. Browser-wide DTO schemas are optional hardening. Small legacy metadata/clipboard controls can benefit from further lifecycle hardening; no claim of zero possible async races is made. Mounted hook state is not durable replay across a browser restart.

B01-020, hosted migration parity, production HTTPS/cookies, live payOS, deployed scheduler/Realtime and comparative bundle/performance evidence require separate scope/evidence. No automatic production GO, complete accessibility certification or exhaustive dynamic-module proof is claimed.
