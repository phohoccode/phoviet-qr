# CLEAN ARCH B01 - Release gate

## Final decision

**LOCAL REFACTOR GO** for the tested B01 worktree. All feasible internal extractions are implemented, final static/source tests pass, and the affected local real-backend/browser scenarios have evidence. This approves local refactor review only. It does not approve deployment or claim the product has no residual debt.

| Target | Verdict | Evidence / limitation |
|---|---|---|
| Local source/refactor | GO | Typecheck, lint, production build, unit 231/231, auth 55/55, UI 466/466 and diff check exit 0 |
| Local Supabase functional regression | PASS within tested scope | Integration 191/191, DB 9/9, payment/pickup HTTP and real private Broadcast exit 0; provider timeout/concurrency use explicit external-provider test doubles |
| Local real browsers | PASS within tested scope | Owner 8/8, lifecycle 10/10 after final source edit, I02 16/16, corrected Realtime 12/12 |
| Linked Supabase / approved staging | NOT VERIFIED; promotion gate remains closed | No hosted parity, RLS, HTTPS, scheduler, provider or deployed Realtime verification in B01 |
| Production/VPS | NO-GO for release from this evidence | No deployment authorization/execution or production acceptance; local cleanliness cannot approve production |

See [QA matrix](CLEAN_ARCH_B01_QA_MATRIX.md) for exact commands, exits, environments, initial failures and raw logs. All counts describe their own suites and must not be summed as an E2E total.

## Local acceptance evidence

- All 277 source TS/TSX files structurally scanned; feature ownership and semantic boundary review documented. No detected local runtime import cycle, client-to-server-only import path, unsafe as-any/as-unknown-as pattern or imported API adapter call in component TSX.
- 20 modified source components, 37 added focused modules, no deleted files. Priority table/menu/bill/customer/queue/settings/payment/report workflows are separated without moving authority into browser hooks.
- Final client source change was scoped owner bill refresh through its existing authorized scheduler. Typecheck/lint/build/full unit/UI and lifecycle browser were rerun afterward. Auth was also rerun. Earlier backend suites remain applicable because this change did not touch server/SQL/payment/claim boundaries.
- The initial hidden-revenue-warning defect has a narrow fix with original failures retained. Realtime fixture failures were traced to exclusive/paid-close/preclaim assumptions and a missing fresh-join measurement precondition. Corrected live/frame/GET/DOM, outage fallback and privacy assertions all pass; failures remain archived.
- git diff --check passes. Protected tracked paths show no package/lockfile, environment or migration-source change from B01. Existing untracked FIX01 lifecycle migration is preserved. No backend/business SQL refactor was needed.

## Definition of done audit

| Required outcome | Disposition |
|---|---|
| Full source/feature audit and priorities | Complete: full audit, AST inventory and ownership evidence |
| Real thin-UI extraction with correct layers and typing | Complete: per-concern hooks, pure selectors/formatters, existing adapters/server services; final lint/typecheck/build |
| Priority components decomposed | Complete: TableManagementView 1669 -> 1125, bill sheet 1507 -> 1164, menu item form 1324 -> 870, queue 813 -> 336; remaining render-heavy JSX justified |
| Ordering/claim/FIFO/payment/lifecycle/revenue behavior protected | Complete within named local tests; no live-provider/hosted claim |
| Available broad checks and triaged failures | Complete: final source suites, real integration/DB/HTTP and four browser matrices; original failures retained with reasons |
| Workspace/security/remote constraints | Complete: pre-existing FIX work preserved; no reset/checkout/commit/deploy/remote migration/environment edit/dependency addition/subagent delegation |
| Six reports, metrics, debt and honest release gate | Complete: links below and reproducible evidence scripts |

## Remaining debt and hosted blockers

1. **B01-020, P2 product/operations debt:** VietQrPaymentSettingsCard's baseline check-connection action is a 700ms simulation, not a provider health probe. A real authenticated contract/product decision is required. It is outside this internal refactor and must not be used as payment-health proof.
2. **Migration parity:** local evidence includes 20261028000100. Prior FIX reports observed missing remote migration parity; B01 did not reverify or apply it remotely. Do not interpret the preserved untracked migration as a new B01 schema change or production readiness.
3. **R01 accounting:** tested existing Vietnam-day/financial authority and category/refund limits are preserved. No new refund/category accounting completeness or hosted revenue audit is claimed.
4. **I02/FIX02:** local close-empty/expired/paid-occupied, explicit close, first-order claim and receipt isolation pass. Hosted deployment must include compatible UI/API/migrations before promotion.
5. **Payment:** signed local provider fixtures and explicit timeout/concurrency doubles establish tested integrity paths only. No live payOS keys/webhooks/settlement/provider-health verification.
6. **Realtime:** local integration, dedicated Broadcast and corrected mounted browser pass. Earlier frame timeouts remain evidence; the live browser now starts from an acknowledged fresh join. Lossless delivery through arbitrary rejoin gaps, hosted scheduler health, HTTPS cookies, full offline/focus/history/token-expiry scenarios and capacity are not certified. Fallback recovery is separately tested.
7. **UX/performance hardening:** two mobile images inspected and scripted widths/semantics pass; no pixel baseline, complete screen-reader certification, comparable bundle/runtime benchmark or broad browser DTO schema audit. Durable mutation recovery after browser restart is separate work.

No production issue was silently fixed through schema/policy changes, and no deployment action was taken. These residuals do not block review of the locally proven B01 refactor; they do block broader claims.

## Deliverables

- [Full source audit and findings](CLEAN_ARCH_B01_FULL_SOURCE_AUDIT.md)
- [Executed refactor plan](CLEAN_ARCH_B01_REFACTOR_PLAN.md)
- [Implementation, exact paths and full-worktree diff provenance](CLEAN_ARCH_B01_IMPLEMENTATION_REPORT.md)
- [Before/after metrics and limitations](CLEAN_ARCH_B01_BEFORE_AFTER_METRICS.md)
- [QA matrix and failure history](CLEAN_ARCH_B01_QA_MATRIX.md)
- This release gate

Owner operation verified in source/local browsers: Tables -> end expired/empty session (or finish orders/settlement and explicitly release the table) -> Open session. Reload and PIN rotation do not extend the fixed session deadline. This guidance assumes the deployed environment actually contains the verified lifecycle implementation.
