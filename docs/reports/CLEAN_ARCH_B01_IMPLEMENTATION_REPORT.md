# CLEAN ARCH B01 - Implementation report

## Result and ownership

Completed the feasible client-boundary refactor in the existing architecture. JSX files delegate asynchronous workflows to focused hooks; API adapters and server/database authority stay in place. B01 owns **20 modified source files and 37 added source modules**, two modified browser scripts, two added unit test files and two audit/metrics scripts. No file was deleted. Exact ownership is recorded in [manifest](evidence/CLEAN_ARCH_B01_CHANGE_MANIFEST.json).

HEAD is `27ce98b` on `main`. The starting worktree already contained FIX01/FIX02 contract/API/security/migration/lifecycle source and tests. They were preserved. TableManagementView, bill sheet and OwnerShell include mixed task context; the full worktree diff must not be presented as a pure B01 patch. Reports and evidence are uncommitted. No new dependencies, environment-file edits, SQL/migration changes, commits, remote writes or deployment were performed by B01.

## Batches, layers and proof

| Concern | Code moved / target layer | Why this boundary | Invariant and evidence |
|---|---|---|---|
| Customer entry/order | use-customer-table-entry, use-active-order-sync; recovery-assistance hook | PIN/GPS events, persistence and read lifecycle are client orchestration; mapping remains pure | Same QR/PIN/Quick/location/holder isolation and order identity. Hook cleanup/dedup, customer UI, real I02/browser/integration |
| Table management | lifecycle, owner-table-commands, owner-table-recovery, owner-table-bill hooks | Each owns one dialog/query/command concern instead of the table render file | Close-empty eligibility and explicit paid close stay on server; stale 409 refetch/version safety. Lifecycle integration and browser UI1-UI10 |
| Bill settlement | table-checkout-actions, table-pin-actions, table-session-close-actions; owner-bill-selector | Financial intent/retry is separate from PIN and close state; snapshot selection is pure | Same request ID/payload after ambiguous result, changed payload gets new intent; no local settlement authority. Hook replay/409/selector and real DB/browser |
| Menu editing | item-draft, item-image, item-form hooks; existing form model retained | Separate draft transitions, image lifecycle and save command; no mega-hook replacement | Same variants/options/stock/price payload and validation; stale upload ignored. Menu unit/UI/integration and real create/edit/upload |
| Menu list | menu-data, menu-commands, pure owner-menu-view-model | One guarded read path and separate mutation workflow | Same filtering/category/search and errors. Menu tests and real browser |
| Queue/pickup | orders-query, order-actions, pickup-verification | Query/filter/detail/pagination lifecycle separate from FIFO/versioned commands | No per-card FIFO bypass or payment bypass. Queue UI/integration, signed local pickup/payment HTTP, Realtime browser |
| Revenue | daily-revenue-report hook | Date/channel read lifecycle belongs in a query hook | API totals, Vietnam timezone and refund/category limits unchanged. Report UI/DB and browser |
| Dashboard/settings | dashboard-data/commands, store-admission, table-ordering-mode, takeaway-qr hooks | Central snapshot scheduler; independent settings/CAS commands | Risk acknowledgment, 409 refetch, policy snapshots, exact ambiguous retry, 300ms dwell. Hook single-path/retry, settings UI/I02/owner browser |
| QR/PIN/dialog output | use-table-qr, use-owner-session-pin, shared use-qr-output; pure QR/PIN helpers; animated-close | Table/session scope, ephemeral credentials and output lifecycle are explicit | Same public URL/SVG/PNG/print; no stored PIN or TTL extension. Late-response/unmount hooks, PIN lifecycle and QR browser |
| Payment | use-takeaway-payment, use-payment-qr-presentation; payment-qr-view-model | Projection/instruction polling and timer/clipboard lifecycle separated from JSX | Parent/local scheduler ownership, abort and intent scope; browser never sets paid. Payment hook/UI and local signed-provider HTTP |
| Small forms | category-form, table-editor; animated close shared with pickup | Reuse only identical close timing; validation and request behavior remain feature-owned | Same fields/errors, focus/Escape, callbacks and 180ms exit; form UI/browser and hook timer cleanup |

## Narrow defects corrected

1. Superseded menu uploads no longer replace a different item's image or an explicitly removed image; blob preview cleanup remains owned by the image hook.
2. Late QR rotation/PIN reveal responses cannot populate a newly selected table/session; PIN remains ephemeral.
3. Payment expiry callbacks fire once per deadline even if the parent recreates the callback. The callback only asks the server to recheck status.
4. Dashboard startup and menu manual refresh no longer compete with duplicate read implementations. Manual owner bill refresh now uses its scoped authorized scheduler; higher-version financial snapshots remain preferred.
5. Added timer/subscription/abort cleanup for extracted workflows, including animations, QR print/copy and table/queue feedback.
6. Baseline DailyRevenueReconciliationBanner had a second unconditional return-null in HEAD. Removing only that line restores existing warning JSX. The first full UI run exposed three failures; all three pass in the final 466-case run. Financial arithmetic and server policies are untouched.
7. Test-only Realtime fixture compatibility: holder A supplies fallback order, B is explicitly denied, paid stays occupied, receipt returns 409 before explicit close, then close/reopen/isolation follow. Original failed evidence is retained; see QA for corrected run and any remaining environment failures.

These are scoped lifecycle/visibility fixes with regression evidence, not public API, SQL, TTL or product-policy changes.

## Component changes

Actual pre-B01 dirty-worktree line baseline; current counts include final extracted components. State/effect/branch methodology and separate HEAD comparisons are in [metrics report](CLEAN_ARCH_B01_BEFORE_AFTER_METRICS.md).

| Component | Before | After |
|---|---:|---:|
| `src/components/owner/tables/TableManagementView.tsx` | 1669 | 1125 |
| `src/components/owner/tables/TableBillSettlementSheet.tsx` | 1507 | 1164 |
| `src/components/owner/menu/OwnerMenuItemForm.tsx` | 1324 | 870 |
| `src/components/customer/CustomerQRContainer.tsx` | 886 | 703 |
| `src/components/customer/cart/PreCheckoutReview.tsx` | 962 | 935 |
| `src/components/owner/menu/OwnerMenuView.tsx` | 1022 | 751 |
| `src/components/owner/orders/OwnerOrdersView.tsx` | 813 | 336 |
| `src/components/owner/reports/DailyRevenueReportView.tsx` | 449 | 353 |
| `src/components/owner/TableSessionDialog.tsx` | 841 | 615 |
| `src/components/owner/tables/TableQrModal.tsx` | 539 | 365 |
| `src/components/owner/settings/StoreAdmissionControlCard.tsx` | 647 | 344 |
| `src/components/owner/settings/TableOrderingModeCard.tsx` | 625 | 439 |
| `src/components/owner/settings/TakeawayQrCard.tsx` | 590 | 350 |
| `src/components/customer/payment/TakeawayPaymentView.tsx` | 440 | 283 |
| `src/components/customer/payment/PaymentQrPanel.tsx` | 335 | 256 |
| `src/components/owner/OwnerShell.tsx` | 420 | 232 |
| `src/components/owner/menu/OwnerCategoryDialog.tsx` | 296 | 194 |
| `src/components/owner/tables/AddEditTableDialog.tsx` | 355 | 223 |
| `src/components/owner/orders/TakeawayPickupVerificationDialog.tsx` | 406 | 304 |

## Exact modified source files

- `src/components/owner/tables/TableManagementView.tsx`
- `src/components/owner/tables/TableBillSettlementSheet.tsx`
- `src/components/owner/menu/OwnerMenuItemForm.tsx`
- `src/components/customer/CustomerQRContainer.tsx`
- `src/components/customer/cart/PreCheckoutReview.tsx`
- `src/components/owner/menu/OwnerMenuView.tsx`
- `src/components/owner/orders/OwnerOrdersView.tsx`
- `src/components/owner/reports/DailyRevenueReportView.tsx`
- `src/components/owner/TableSessionDialog.tsx`
- `src/components/owner/tables/TableQrModal.tsx`
- `src/components/owner/settings/StoreAdmissionControlCard.tsx`
- `src/components/owner/settings/TableOrderingModeCard.tsx`
- `src/components/owner/settings/TakeawayQrCard.tsx`
- `src/components/customer/payment/TakeawayPaymentView.tsx`
- `src/components/customer/payment/PaymentQrPanel.tsx`
- `src/components/owner/OwnerShell.tsx`
- `src/components/owner/menu/OwnerCategoryDialog.tsx`
- `src/components/owner/tables/AddEditTableDialog.tsx`
- `src/components/owner/orders/TakeawayPickupVerificationDialog.tsx`
- `src/components/owner/reports/DailyRevenueReconciliationBanner.tsx`

## Exact added source modules

| Added path | Responsibility |
|---|---|
| `src/components/customer/cart/use-table-recovery-assistance.ts` | customer recovery challenge/copy lifecycle |
| `src/components/customer/order/use-active-order-sync.ts` | active order persistence, deduped polling and cleanup |
| `src/components/customer/payment/payment-qr-view-model.ts` | pure SVG/image payload serialization |
| `src/components/customer/payment/use-payment-qr-presentation.ts` | deadline and clipboard lifecycle |
| `src/components/customer/payment/use-takeaway-payment.ts` | authorized order/payment projection and instruction polling |
| `src/components/customer/use-customer-table-entry.ts` | PIN/GPS entry presentation orchestration |
| `src/components/owner/menu/owner-menu-view-model.ts` | pure menu filtering |
| `src/components/owner/menu/use-owner-category-form.ts` | category validation/save and close state |
| `src/components/owner/menu/use-owner-menu-commands.ts` | menu delete/toggle commands |
| `src/components/owner/menu/use-owner-menu-data.ts` | guarded menu/category reads and refresh |
| `src/components/owner/menu/use-owner-menu-item-draft.ts` | draft/options/mode transition state |
| `src/components/owner/menu/use-owner-menu-item-form.ts` | save payload/error orchestration |
| `src/components/owner/menu/use-owner-menu-item-image.ts` | upload/preview identity and cleanup |
| `src/components/owner/orders/use-owner-order-actions.ts` | FIFO/ready/complete/pickup commands |
| `src/components/owner/orders/use-owner-orders-query.ts` | queue/detail/filter/pagination snapshots |
| `src/components/owner/orders/use-pickup-verification.ts` | pickup input/verification dialog lifecycle |
| `src/components/owner/qr/qr-view-model.ts` | pure public URL and active QR selection |
| `src/components/owner/qr/use-qr-output.ts` | shared public QR copy/SVG/PNG/print lifecycle |
| `src/components/owner/reports/use-daily-revenue-report.ts` | guarded date/channel report reads |
| `src/components/owner/settings/use-store-admission.ts` | admission CAS/risk and exact uncertain retry |
| `src/components/owner/settings/use-table-ordering-mode.ts` | ordering policy form and versioned mutation |
| `src/components/owner/settings/use-takeaway-qr.ts` | takeaway QR read/create orchestration |
| `src/components/owner/tables/owner-bill-selector.ts` | pure session/snapshot precedence |
| `src/components/owner/tables/table-pin-format.ts` | pure PIN formatting and contiguous copy value |
| `src/components/owner/tables/use-owner-session-pin.ts` | session-scoped reveal/rotate/migrate state |
| `src/components/owner/tables/use-owner-table-bill.ts` | selected bill scheduler and owner command callbacks |
| `src/components/owner/tables/use-owner-table-commands.ts` | table CRUD/open and owner PIN callbacks |
| `src/components/owner/tables/use-owner-table-recovery.ts` | device transfer/recovery workflow |
| `src/components/owner/tables/use-table-checkout-actions.ts` | versioned checkout/payment intent workflow |
| `src/components/owner/tables/use-table-editor.ts` | table editor input/validation/save state |
| `src/components/owner/tables/use-table-management-lifecycle.ts` | table dialogs, local feedback and eligibility composition |
| `src/components/owner/tables/use-table-pin-actions.ts` | bill-sheet PIN UI actions |
| `src/components/owner/tables/use-table-qr.ts` | table-scoped QR rotation |
| `src/components/owner/tables/use-table-session-close-actions.ts` | explicit close/empty-close command state |
| `src/components/owner/use-animated-dialog-close.ts` | shared 180ms close callback cleanup |
| `src/components/owner/use-owner-dashboard-commands.ts` | dashboard table/QR/device command projection |
| `src/components/owner/use-owner-dashboard-data.ts` | dashboard tables/QR scheduler and settings read |

## Tests and tools

modifiedTests:

- `tests/integration/exclusive-session/clean-code-a02-owner-ui-browser.mjs`
- `tests/integration/realtime/browser-acceptance.mjs`

addedTests:

- `tests/unit/customer-active-order-sync.test.ts`
- `tests/unit/clean-arch-b01-hooks.test.ts`

addedScripts:

- `scripts/clean-arch-audit.mjs`
- `scripts/clean-arch-metrics.mjs`

Deleted files: **none**. The two new unit files execute pure helpers and extracted hooks with deterministic React-host/adapter mocks; they are unit evidence, not browser/backend evidence. Existing route/service/DB/browser suites provide the real-runtime checks.

## Full tracked worktree diff stat

This includes preserved FIX01/FIX02 and test-generated evidence. Untracked modules, reports, migration and tests do not appear in git diff --stat. Use the [change manifest](evidence/CLEAN_ARCH_B01_CHANGE_MANIFEST.json) to distinguish them. The standalone historical Git status and diff-stat snapshots were moved out of `docs` during cleanup; the diff summary below remains available.

```text
 docs/contracts/types.ts                            |   36 +-
 .../handoffs/evidence/P4_C04_LOCAL_HTTP_TRACE.json |    8 +-
 docs/handoffs/evidence/P4_C04_LOCAL_STRESS.json    |    6 +-
 .../evidence/CLEAN_CODE_A02_OWNER_BROWSER.json     |    4 +-
 .../I02_FIX01_PAYMENT_CHECKOUT50_TIMINGS.json      |    8 +-
 .../evidence/REALTIME_I01_LOCAL_HTTP_SNAPSHOT.json |   10 +-
 .../REALTIME_I01_LOCAL_PRIVATE_BROADCAST.json      |    8 +-
 docs/reports/evidence/REALTIME_QA01_BROWSER.json   |   88 +-
 .../reports/evidence/REALTIME_QA01_HTTP_TRACE.json |  358 +++----
 .../TET_QR_QUICK_EXCLUSIVE_I02_BROWSER.json        |    4 +-
 src/components/customer/CustomerQRContainer.tsx    |  197 +---
 src/components/customer/cart/PreCheckoutReview.tsx |   39 +-
 src/components/customer/payment/PaymentQrPanel.tsx |   99 +-
 .../customer/payment/TakeawayPaymentView.tsx       |  181 +---
 src/components/owner/OwnerShell.tsx                |  204 +---
 src/components/owner/TableSessionDialog.tsx        |  264 +----
 src/components/owner/menu/OwnerCategoryDialog.tsx  |  118 +--
 src/components/owner/menu/OwnerMenuItemForm.tsx    |  492 +--------
 src/components/owner/menu/OwnerMenuView.tsx        |  309 +-----
 src/components/owner/orders/OwnerOrdersView.tsx    |  535 +---------
 .../orders/TakeawayPickupVerificationDialog.tsx    |  116 +--
 .../reports/DailyRevenueReconciliationBanner.tsx   |    2 -
 .../owner/reports/DailyRevenueReportView.tsx       |  112 +--
 .../owner/settings/StoreAdmissionControlCard.tsx   |  321 +-----
 .../owner/settings/TableOrderingModeCard.tsx       | 1062 ++++++++------------
 src/components/owner/settings/TakeawayQrCard.tsx   |  260 +----
 src/components/owner/tables/AddEditTableDialog.tsx |  144 +--
 .../owner/tables/TableBillSettlementSheet.tsx      |  624 +++++-------
 .../owner/tables/TableManagementView.tsx           |  609 +++--------
 src/components/owner/tables/TableQrModal.tsx       |  196 +---
 src/components/owner/tables/billing-types.ts       |    7 +
 src/features/owner/api-client.ts                   |    3 +-
 src/lib/validations/session-billing.ts             |    8 +-
 src/server/security/api.ts                         |    7 +-
 src/types/contracts/table-qr.ts                    |    4 +-
 .../clean-code-a02-owner-ui-browser.mjs            |   56 +-
 tests/integration/realtime/browser-acceptance.mjs  |   47 +-
 tests/integration/reports/daily-revenue.test.ts    |    6 +-
 38 files changed, 1398 insertions(+), 5154 deletions(-)
```

## Residual debt and release limits

- B01-020: simulated VietQR connection status needs an authenticated provider-health contract/product decision. Existing delay is not evidence of provider health.
- Remaining JSX conditions, short maps, direct callbacks and simple clipboard feedback are intentional; no claim of every possible late-promise race being eliminated.
- Browser DTO schema hardening and mutation replay across full browser restarts remain separate work. No client-side authorization was introduced.
- No measured bundle/runtime improvement or exhaustive screen-reader/pixel certification. Two mobile screenshots were visually inspected; widths/semantics were exercised by browsers.
- Local migration evidence includes 20261028000100. Prior reports noted remote parity gaps; they were not remotely rechecked or repaired by B01.
- Live payOS, hosted RLS/migrations, deployed scheduler/Realtime, HTTPS cookie behavior and production capacity remain unverified. See [release gate](CLEAN_ARCH_B01_RELEASE_GATE.md).
