# CLEAN ARCH B01 - Refactor plan and completed batches

Target: current dirty worktree on `main`, HEAD `27ce98b`. Pre-existing FIX01/FIX02 changes are preserved. This is the final execution plan; exact results and logs are in [QA matrix](CLEAN_ARCH_B01_QA_MATRIX.md).

## Boundary decisions

Keep JSX, short render maps/conditions, focus and simple field toggles in components. Put client state, lifecycle and asynchronous event orchestration in focused hooks; deterministic selection/formatting in pure modules. Reuse existing feature adapters and server services. Claim, authorization, stock, FIFO, payment, settlement and receipt decisions remain server/database responsibilities.

Preserve public API shapes/statuses, TTL, policy snapshots, routes, important UI copy, currency, theme, font and mobile layouts. No new dependency, remote migration, deployment, environment-file edit or commit is part of B01.

## Executed sequence

| Batch | Completed scope | Risk and invariant | Verification |
|---|---|---|---|
| 0 | All-source inventory, dirty-worktree line baseline, scripts/migrations and ownership | High provenance risk: preserve FIX work; HEAD is a separate comparator | Git evidence, AST inventory, contracts and prior reports |
| 1 | Customer active-order sync, table entry, recovery assistance | Medium/high: dedup, abort/cleanup; same QR/PIN/GPS/holder authority and order idempotency | Hooks, customer UI, full integration, I02 browser |
| 2 | Table lifecycle, CRUD/session commands, recovery and bill reads | High: same 409 refetch, session identity, close-empty and paid-occupied semantics | Lifecycle UI/integration/browser, scoped refresh regression |
| 3 | Bill checkout/PIN/close hooks and pure bill selector | High: exact uncertain retry identity/payload, versions, owner confirmation and server money authority | Retry/409/selector hooks, billing integration/browser |
| 4 | Menu item draft/image/save, list data/commands and selector | Medium/high: preserve variants/options/prices; invalidate superseded uploads | Menu unit/UI/integration, real create/edit/upload browser |
| 5 | Queue query/action and pickup verification hooks | High: atomic FIFO/payment eligibility remain server-side; preserve abort/generation guards | Queue UI/integration, pickup HTTP, Realtime browser |
| 6 | Daily-revenue read hook and baseline hidden-warning fix | Medium: financial calculation and date/channel contracts unchanged | Full UI including three original warning failures, report DB/browser |
| 7 | Dashboard data/commands, admission/mode/takeaway QR | High: one initial table/QR read path; settings CAS, risk acknowledgment and ambiguous retry | Single-path/retry hooks, settings UI/integration, I02/owner browser |
| 8 | Table QR/PIN, shared QR output, pure formatting, animated close | High for credentials: scoped response guards; no PIN storage or TTL extension; cleaned timers | Late-response/unmount hooks, PIN lifecycle/QR browser |
| 9 | Takeaway payment synchronization and QR presentation | High: parent scheduler ownership, server-paid authority, scope/abort cleanup, expiry once/deadline | Payment hooks/UI and signed-provider local HTTP replay/ledger checks |
| 10 | Category/table forms, timer cleanup, scoped bill retry, reports and final evidence | Medium: same validation, request IDs, callback, Escape/focus and error behavior | Final typecheck/lint/build/unit/UI, lifecycle browser, diff/import checks |

All feasible extraction batches above are implemented. Exact paths, concerns, evidence and residual debt are in [implementation report](CLEAN_ARCH_B01_IMPLEMENTATION_REPORT.md) and [full audit](CLEAN_ARCH_B01_FULL_SOURCE_AUDIT.md).

## Test compatibility corrections

The Realtime fixture predated exclusive-session and FIX02 semantics. Its corrected sequence asserts nonholder B is denied, holder A can order during WS outage, paid remains occupied, receipt is unavailable until explicit close, and the next session is isolated. These are test-only corrections against current contracts/migrations. Initial failures remain separate evidence.

## Retained and deferred

- Existing cart, voice, authorized Realtime controller and server/API boundaries are appropriate; no speculative rewrite.
- PreCheckoutReview remains large because most code renders states; no async handler or adapter call remains. Short JSX maps/conditions and simple interaction state remain local.
- B01-020: baseline VietQR connection control simulates a delay. A real authenticated provider-health contract/product decision is needed; no health endpoint or success result was invented.
- Broad browser DTO schemas, restart-durable mutation recovery, full accessibility certification and quantitative bundle/runtime comparison are outside the proven result.
- Hosted migration parity including `20261028000100`, staging, HTTPS cookies, live payOS and deployed scheduler/Realtime require separately authorized environment verification.

## Final acceptance

Typecheck precedes build to avoid `.next` conflicts. Real backend suites use local Supabase; browsers use Chromium and isolated local apps. Preserve failures alongside corrected runs. Recompute AST/metrics and inspect diff, API/migration ownership and the attachment's definition of done. Local acceptance does not approve a hosted release.
