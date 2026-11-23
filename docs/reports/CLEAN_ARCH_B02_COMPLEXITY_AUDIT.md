# Complexity and Responsibility Audit

## Scope

This audit covers the current worktree under src/, scripts/, supabase/ and the relevant integration and UI tests. It is a structural audit, not an instruction to split every long file.

The scan found 626 code and stylesheet files across the current worktree. It covered 354 under src/ including 352 TS/TSX, 195 under tests/, 52 under supabase/, 24 under scripts/ and the public service worker. The worktree includes parallel UI and KDS changes.

The TypeScript AST shortlist included 75 files under src/ with at least 225 lines, at least 34 branching constructs, or at least 12 state/effect calls. Branching counts include conditionals in JSX, logical operators, loops and catch blocks. Treat them as screening signals. Findings below use nonblank line counts and give priority to files where the proposed extraction isolates a workflow or creates a component that can be tested independently. The earlier [B01 plan](CLEAN_ARCH_B01_REFACTOR_PLAN.md) extracted hooks from several of these screens. This audit focuses on the responsibilities that remain.

## Priority Findings

### P1 — Web Push hook combines five workflows

- Path: src/components/owner/settings/use-owner-web-push.ts:94
- Size: 730 lines.
- Responsibilities: browser capability detection, service-worker subscription access, server config caching, local disable-intent recovery, automatic resync, explicit enable, disable, test notification, preference updates, retry timing and mounted/epoch guards.
- Why it matters: resyncStatus is about 220 lines and coordinates both read reconciliation and mutation recovery. The hook has several independent refs and multiple retry policies. A change to one flow can invalidate another flow's epoch or message state.
- Extraction: keep the public hook as a facade. Move browser subscription operations to web-push-browser.ts, config/device reconciliation to use-web-push-sync.ts, and enable/disable/test commands to web-push-commands.ts.
- Preserve: local disable intent, configured VAPID key checks, server state authority, retry windows and late-response guards.
- Risk: high. Add focused tests before moving code.

### P1 — Table billing sheet still owns too many presentation branches

- Path: src/components/owner/tables/TableBillSettlementSheet.tsx:59
- Size: 1,259 lines.
- Responsibilities: bill snapshot display, open/checkout/paid/occupied states, payment method selection, settlement retry, PIN/QR tab, close-empty flow, outstanding-order warnings, receipt actions and several dialogs.
- Existing hooks correctly own mutations, but the sheet still owns the complete state presentation tree.
- Extraction: split presentational sections into TableBillStatusBanner, TableBillOrderBreakdown, TableBillPaymentSection, TableBillPinPanel, TableBillReceiptSection and TableBillDialogs. Keep the sheet as composition and tab state.
- Preserve: exact bill version, request ID replay, payment method, close eligibility and receipt access.
- Risk: high. Snapshot selection and action placement must stay in the parent.

### P1 — Table management view mixes inventory, session actions and modal composition

- Path: src/components/owner/tables/TableManagementView.tsx:122
- Size: 1,129 lines.
- Responsibilities: table data loading, table filtering, open/close/recover actions, QR/PIN flows, bill loading, table-card rendering, menus and modal mounting.
- Existing lifecycle, command, recovery and bill hooks reduce network logic, but the component still coordinates unrelated table, session and billing surfaces.
- Extraction: TableManagementToolbar, TableGrid, TableCard, TableActionMenu and TableManagementDialogs. Keep selection, modal routing and shared refresh in the parent.
- Preserve: selected table/session identity, cross-tab refresh and stale-version errors.
- Risk: high.

### P1 — Customer QR container remains an orchestration monolith

- Path: src/components/customer/CustomerQRContainer.tsx:74
- Size: 759 lines.
- Responsibilities: QR resolution, table entry, active-order sync, cart store wiring, menu/item detail, bill sheet, tracking sheet, session verification and mode switching.
- Several child components already exist, but the parent still owns the complete customer journey and many cross-surface callbacks.
- Extraction: keep QR/session and cart ownership in the current container. Move menu composition and the active-order, bill and tracking overlays into focused components. Reuse the existing entry, bill and active-order hooks. Consider a new orchestration hook only if the remaining coordination has a distinct lifecycle.
- Preserve: QR scope, session grant, active-order binding, cart lifetime and navigation callbacks.
- Risk: high. Do not move authorization decisions into client state.

### P1 — Menu item form mixes draft editing with a large JSX editor

- Path: src/components/owner/menu/OwnerMenuItemForm.tsx:41
- Size: 1,010 lines.
- Responsibilities: identity/category fields, price mode, variants, image upload, availability, visibility, options/toppings, validation display, submit footer and mode-switch confirmation.
- The hook already owns state and commands, so remaining extraction is primarily presentation.
- Extraction: MenuItemBasicFields, MenuItemPricingFields, MenuItemVariantsEditor, MenuItemImageEditor, MenuItemOptionsEditor and MenuItemFormFooter.
- Preserve: field IDs, error mapping, upload identity guards, variant defaults and submit payload.
- Risk: medium/high.

### P1 — Checkout review renders every failure and recovery state

- Path: src/components/customer/cart/PreCheckoutReview.tsx:83
- Size: 1,014 lines.
- Responsibilities: cart summary, readiness, admission pause, capacity, rate limit countdown, menu conflict, table conflict, uncertain submit, recovery assistance, confirmed order, takeaway payment and pairing/recovery UI.
- The file is mostly rendering, so splitting by state branch is safer than extracting arbitrary line ranges.
- Extraction: PreCheckoutStatusBanners, PreCheckoutCartSummary, PreCheckoutSubmitFooter, PreCheckoutRecoveryPanel and PreCheckoutConfirmedState. Keep current checkout status derivation in the parent or a pure selector.
- Preserve: exact retry intent, cart retention on uncertain/network errors, server ticket authority and payment transition.
- Risk: high.

### P2 — Owner menu list still combines data state and a large grid/dialog tree

- Path: src/components/owner/menu/OwnerMenuView.tsx:69
- Size: 808 lines.
- Responsibilities: list filters, category pills, item grid, availability toggles, edit/delete actions, category dialog and item form mounting.
- Existing data, command and view-model modules are a good boundary. The remaining split is mostly visual.
- Extraction: OwnerMenuToolbar, OwnerMenuCategoryPills, OwnerMenuGrid, OwnerMenuItemCard and OwnerMenuDialogs.
- Risk: medium.

### P2 — Customer bill sheet is a second large state renderer

- Path: src/components/customer/bill/TableBillSheet.tsx:87
- Size: 844 lines.
- Responsibilities: open/checkout/paid receipt states, refresh/offline banners, receipt rendering, order breakdown, payment instructions and loading/error states.
- Extraction: BillSheetStateHeader, PaidReceiptCard, BillOrderGroups, BillPaymentInstructions and BillSheetFeedback.
- Preserve: receipt access state, no receipt before explicit close and bill version messaging.
- Risk: medium/high.

### P2 — Owner web-push client mixes transport and device capability helpers

- Path: src/features/owner/web-push-client.ts:1
- Size: 404 lines.
- Responsibilities: browser capability detection, base64 conversion, API request adapter, device state parsing and command error mapping.
- Extraction: web-push-capabilities.ts, web-push-api.ts and web-push-device.ts.
- Preserve: API envelopes, request IDs and key identity checks.
- Risk: medium.

### P2 — Dine-in checkout hook is a mutation state machine

- Path: src/components/customer/order/useDineInCheckout.ts:118
- Size: 454 lines.
- Responsibilities: draft normalization, immutable pending intent, uncertain replay, navigation recovery, confirmed response and error mapping.
- Extraction: checkout-intent-storage.ts, checkout-error-policy.ts and use-checkout-command.ts.
- Preserve: same request ID for uncertain retries, payload immutability and cart clearing only after confirmation.
- Risk: high. The current hook is cohesive enough to keep until tests cover each extracted module.

### P2 — Owner order action hook contains five mutation families

- Path: src/components/owner/orders/use-owner-order-actions.ts:16
- Size: 330 lines.
- Responsibilities: claim, ready, complete, takeaway pickup, cash confirmation and C01 cancellation.
- Extraction: use-owner-queue-actions, use-owner-fulfillment-actions, use-owner-takeaway-actions and use-owner-cancellation-actions.
- Preserve: request ID reuse, expected version and stale selection handling.
- Risk: high. Keep one owner for the ready/complete pending intent and per-order loading. Start with pickup/cash and cancellation flows and extract shared handling only where retry semantics match.

## Additional Candidates

| Source | Independent responsibilities and proposed cut | Behavior to verify |
| --- | --- | --- |
| [OrderTrackingView.tsx](../../src/components/customer/order/OrderTrackingView.tsx#L215) | Move the timeline and item snapshot into components. Keep navigation, voice scope and the existing snapshot hook with the view. | Offline feedback, takeaway pickup and safe refresh when switching order IDs. |
| [active-order-storage.ts](../../src/components/customer/order/active-order-storage.ts#L142) | Move badge and subtitle formatting to a view model. Keep storage keys, persistence and cross-tab subscribers together. | QR scope, storage compatibility and clearing the correct order. |
| [OwnerOrdersView.tsx](../../src/components/owner/orders/OwnerOrdersView.tsx#L409) and [OrderDetailPanel.tsx](../../src/components/owner/orders/OrderDetailPanel.tsx#L181) | The view already delegates query and actions. Extract the orders list and the detail lines/action section. Keep the shared selection and pagination state in the view. | History timestamps on desktop and mobile, stable loaded window, ready/cancel of the selected order and per-order pending indicators. |
| [OrderFilters.tsx](../../src/components/owner/orders/OrderFilters.tsx#L37) | The branching mostly repeats the same view/status control rendering. Drive the repeated buttons from typed option data if the pressed, disabled and loading behaviors are equivalent. | Existing chips, counts, ARIA labels and filter reset behavior. |
| [TableSessionDialog.tsx](../../src/components/owner/TableSessionDialog.tsx#L298) | The opened-session dialog and table detail dialog are separate entry points in the same file. Move each to its own component when editing this area. | PIN scope, timer cleanup, QR copy and focus on close. |
| [TakeawayPaymentView.tsx](../../src/components/customer/payment/TakeawayPaymentView.tsx) and [use-takeaway-payment.ts](../../src/components/customer/payment/use-takeaway-payment.ts#L88) | Separate the cash fallback and renewal presentation. Keep the hook responsible for scheduling. Extract pure projection logic only where it duplicates existing payment-state rules. | Only one scheduler per scope, server-confirmed paid state and stale renewal responses. |
| [use-store-admission.ts](../../src/components/owner/settings/use-store-admission.ts#L100) | Channel and master mutations have different acknowledgment flows. Extract pure error and intent handling where shared, leaving synchronization in one hook. | Exact retry payload, CAS conflict refetch and scope of risk acknowledgment. |
| [ItemDetailSheet.tsx](../../src/components/customer/ItemDetailSheet.tsx#L54) and [CartSheet.tsx](../../src/components/customer/cart/CartSheet.tsx#L80) | Extract variant/topping selectors and cart empty/list/footer views. Keep draft selection and checkout intent ownership with the respective parents. | Required variant, stock changes and preservation of cart state on dismiss or uncertain submit. |
| [MagicDotBackground.tsx](../../src/components/ui/MagicDotBackground.tsx#L91) | If the animation changes again, isolate pure drawing/projection from the effect that owns resize, visibility, pointer events and animation-frame cleanup. | Reduced motion, visibility pause and unmount cleanup. |
| [service.ts](../../src/server/payments/service.ts#L115) | Customer reads, payOS provisioning, webhook receipt and the reconciliation worker share one module. Move the worker to its own entry point first. Keep provider recovery and lease handling with provisioning. | Same reference and lease on retry, signed webhook as the payment authority, durable backlog and pickup recovery. |
| [event-feed.ts](../../src/server/voice/event-feed.ts#L66) | Cursor encoding, authorization and event projection can be tested separately. Extract the server-only cursor codec if it gets another consumer or needs its own tests. | Principal/scope binding, expiry and unchanged cursor compatibility. |

For KDS, the display delegates synchronization to the kitchen hook and composes separately scoped header, ticket and connection components. The read-only contract stays with the snapshot, auth and scoped transport modules. [Kitchen display](../../src/components/kitchen/KitchenDisplayView.tsx#L27) · [Kitchen snapshot](../../src/features/kitchen/use-kitchen-snapshot.ts#L17)

## Keep Cohesive

These modules are large or branch-heavy, but splitting them now would weaken existing boundaries.

- src/features/cart/domain.ts: pure cart reducer and deterministic selectors. Keep as one domain module.
- src/features/realtime/controller.ts: one snapshot lifecycle state machine. Keep together.
- src/features/voice/runtime.ts: browser voice runtime with ownership, permission and lifecycle invariants. Extract only pure policy tables.
- src/features/voice/scheduler.ts: queue ordering, deduplication and drain behavior form one scheduler contract.
- src/server/payments/payos.ts: provider adapter boundary is correctly cohesive.
- src/server/orders/owner-service.ts: cursor sealing and RPC delegation are a small server boundary, not a monolith.
- supabase/migrations/*.sql: applied migrations are immutable release units. Do not split them after deployment.
- src/lib/mocks/ui-preview.ts: fixture data is intentionally large and should not be treated as production logic.
- tests/integration/payments/payments.test.ts and the larger browser acceptance scripts are candidates for test-only restructuring. The payment suite contains cross-scenario assertions about ticket counters and FIFO, so isolate fixtures by scenario before distributing assertions across files. Preserve real signed webhook and concurrency coverage.
- Dashboard, report date/CSV and QR output already have focused hooks or pure modules. Keep small wrappers, skeletons, cards, typed contracts and styles in their current roles unless a second responsibility emerges.

## Recommended Order

1. Extract use-owner-web-push.ts into browser, sync and command modules.
2. Split TableBillSettlementSheet.tsx into presentational sections without moving authority or mutations.
3. Split TableManagementView.tsx into grid/card/dialog composition.
4. Split CustomerQRContainer.tsx by customer mode and session orchestration.
5. Split OwnerMenuItemForm.tsx into editor sections.
6. Split PreCheckoutReview.tsx by mutually exclusive status sections.
7. Split TableBillSheet.tsx and OwnerMenuView.tsx.
8. Revisit useDineInCheckout.ts and use-owner-order-actions.ts after adding focused tests.

## Refactoring Rules

- Preserve public component props and API response shapes.
- Move one responsibility per change batch.
- Keep authorization, FIFO, payment and settlement decisions server-side.
- Add focused tests for every moved async lifecycle and every stale-response guard.
- Do not introduce a generic utils.ts or components.tsx dumping ground.
- Do not split short JSX maps, labels or status badges solely to reduce line count.
- Re-run typecheck, lint, unit/UI tests and the affected integration/browser suite after each batch.

## Verification

The static import scan of 352 TS/TSX files found no cycles or client imports reaching a server-only module. It follows local static imports and literal dynamic imports, with Next server actions treated as a boundary. The audit made no runtime changes or database calls. Functional and performance results require verification during each refactor.

## Structural Shortlist

The figures below count physical lines, including comments and blank lines. Outside src/, the screening thresholds were at least 300 lines or at least 45 branching constructs. SQL rows use line counts only.

### Application files selected by the scan

| Source | Lines | Branching constructs | State/Effect calls |
| --- | ---: | ---: | ---: |
| [src/components/owner/settings/use-owner-web-push.ts](../../src/components/owner/settings/use-owner-web-push.ts) | 742 | 193 | 8/2 |
| [src/components/customer/CustomerQRContainer.tsx](../../src/components/customer/CustomerQRContainer.tsx) | 807 | 140 | 9/2 |
| [src/features/cart/domain.ts](../../src/features/cart/domain.ts) | 202 | 136 | 0/0 |
| [src/components/owner/tables/TableBillSettlementSheet.tsx](../../src/components/owner/tables/TableBillSettlementSheet.tsx) | 1319 | 125 | 4/2 |
| [src/components/customer/cart/PreCheckoutReview.tsx](../../src/components/customer/cart/PreCheckoutReview.tsx) | 1072 | 108 | 1/1 |
| [src/components/owner/orders/OrderFilters.tsx](../../src/components/owner/orders/OrderFilters.tsx) | 342 | 102 | 0/0 |
| [src/features/voice/runtime.ts](../../src/features/voice/runtime.ts) | 417 | 99 | 0/0 |
| [src/components/customer/bill/TableBillSheet.tsx](../../src/components/customer/bill/TableBillSheet.tsx) | 887 | 94 | 3/0 |
| [src/components/owner/menu/OwnerMenuItemForm.tsx](../../src/components/owner/menu/OwnerMenuItemForm.tsx) | 1055 | 86 | 0/0 |
| [src/components/customer/ItemDetailSheet.tsx](../../src/components/customer/ItemDetailSheet.tsx) | 642 | 83 | 8/1 |
| [src/components/customer/payment/use-takeaway-payment.ts](../../src/components/customer/payment/use-takeaway-payment.ts) | 210 | 82 | 10/3 |
| [src/components/owner/tables/TableManagementView.tsx](../../src/components/owner/tables/TableManagementView.tsx) | 1185 | 81 | 7/1 |
| [src/features/owner/orders-window.ts](../../src/features/owner/orders-window.ts) | 177 | 76 | 0/0 |
| [src/components/owner/settings/use-store-admission.ts](../../src/components/owner/settings/use-store-admission.ts) | 333 | 69 | 7/1 |
| [src/features/realtime/controller.ts](../../src/features/realtime/controller.ts) | 189 | 68 | 0/0 |
| [src/features/voice/selector.ts](../../src/features/voice/selector.ts) | 235 | 64 | 0/0 |
| [src/features/owner/web-push-client.ts](../../src/features/owner/web-push-client.ts) | 404 | 62 | 0/0 |
| [src/components/customer/order/OrderTrackingView.tsx](../../src/components/customer/order/OrderTrackingView.tsx) | 727 | 61 | 0/1 |
| [src/components/customer/order/useDineInCheckout.ts](../../src/components/customer/order/useDineInCheckout.ts) | 485 | 61 | 5/0 |
| [src/server/orders/owner-service.ts](../../src/server/orders/owner-service.ts) | 112 | 58 | 0/0 |
| [src/features/voice/scheduler.ts](../../src/features/voice/scheduler.ts) | 251 | 57 | 0/0 |
| [src/components/owner/orders/OrderDetailPanel.tsx](../../src/components/owner/orders/OrderDetailPanel.tsx) | 481 | 56 | 0/0 |
| [src/components/customer/cart/CartSheet.tsx](../../src/components/customer/cart/CartSheet.tsx) | 700 | 54 | 6/1 |
| [src/components/ui/MagicDotBackground.tsx](../../src/components/ui/MagicDotBackground.tsx) | 362 | 54 | 0/1 |
| [src/features/cart/store.ts](../../src/features/cart/store.ts) | 137 | 54 | 0/0 |
| [src/components/owner/orders/use-owner-order-actions.ts](../../src/components/owner/orders/use-owner-order-actions.ts) | 366 | 53 | 7/0 |
| [src/components/owner/menu/OwnerMenuView.tsx](../../src/components/owner/menu/OwnerMenuView.tsx) | 852 | 51 | 7/1 |
| [src/components/owner/tables/table-lifecycle-view-model.ts](../../src/components/owner/tables/table-lifecycle-view-model.ts) | 373 | 50 | 0/0 |
| [src/components/owner/tables/use-owner-session-pin.ts](../../src/components/owner/tables/use-owner-session-pin.ts) | 240 | 50 | 12/1 |
| [src/components/owner/menu/owner-menu-item-form-model.ts](../../src/components/owner/menu/owner-menu-item-form-model.ts) | 235 | 49 | 0/0 |
| [src/features/voice/guest-runtime.ts](../../src/features/voice/guest-runtime.ts) | 241 | 47 | 0/1 |
| [src/components/owner/reports/DailyRevenueReportView.tsx](../../src/components/owner/reports/DailyRevenueReportView.tsx) | 352 | 45 | 0/0 |
| [src/server/voice/event-feed.ts](../../src/server/voice/event-feed.ts) | 286 | 45 | 0/0 |
| [src/components/customer/payment/TakeawayPaymentView.tsx](../../src/components/customer/payment/TakeawayPaymentView.tsx) | 531 | 43 | 4/1 |
| [src/components/owner/tables/use-table-checkout-actions.ts](../../src/components/owner/tables/use-table-checkout-actions.ts) | 200 | 43 | 7/1 |
| [src/components/owner/orders/use-owner-orders-query.ts](../../src/components/owner/orders/use-owner-orders-query.ts) | 109 | 41 | 4/3 |
| [src/lib/validations/orders.ts](../../src/lib/validations/orders.ts) | 106 | 40 | 0/0 |
| [src/components/customer/order/active-order-storage.ts](../../src/components/customer/order/active-order-storage.ts) | 234 | 39 | 0/0 |
| [src/components/owner/orders/OwnerOrdersView.tsx](../../src/components/owner/orders/OwnerOrdersView.tsx) | 553 | 37 | 4/2 |
| [src/components/owner/orders/DineInCancelOrderDialog.tsx](../../src/components/owner/orders/DineInCancelOrderDialog.tsx) | 396 | 37 | 5/2 |
| [src/server/payments/payos.ts](../../src/server/payments/payos.ts) | 181 | 37 | 0/0 |
| [src/components/customer/use-customer-table-entry.ts](../../src/components/customer/use-customer-table-entry.ts) | 125 | 37 | 4/0 |
| [src/components/owner/settings/use-table-ordering-mode.ts](../../src/components/owner/settings/use-table-ordering-mode.ts) | 214 | 36 | 10/1 |
| [src/components/owner/TableSessionDialog.tsx](../../src/components/owner/TableSessionDialog.tsx) | 760 | 35 | 2/1 |
| [src/components/customer/MenuPreviewSection.tsx](../../src/components/customer/MenuPreviewSection.tsx) | 348 | 34 | 2/0 |
| [src/components/customer/QRResolutionStateView.tsx](../../src/components/customer/QRResolutionStateView.tsx) | 467 | 33 | 1/1 |
| [src/components/owner/settings/OwnerWebPushCard.tsx](../../src/components/owner/settings/OwnerWebPushCard.tsx) | 461 | 32 | 1/0 |
| [src/components/owner/settings/StoreAdmissionControlCard.tsx](../../src/components/owner/settings/StoreAdmissionControlCard.tsx) | 267 | 31 | 0/0 |
| [src/components/owner/auth/OwnerLoginForm.tsx](../../src/components/owner/auth/OwnerLoginForm.tsx) | 325 | 29 | 6/0 |
| [src/components/customer/payment/PaymentQrPanel.tsx](../../src/components/customer/payment/PaymentQrPanel.tsx) | 306 | 29 | 0/0 |
| [src/components/customer/cart/EditCartItemDialog.tsx](../../src/components/customer/cart/EditCartItemDialog.tsx) | 297 | 29 | 6/1 |
| [src/components/owner/menu/use-owner-menu-item-form.ts](../../src/components/owner/menu/use-owner-menu-item-form.ts) | 225 | 29 | 6/3 |
| [src/components/customer/cart/usePresentationCart.ts](../../src/components/customer/cart/usePresentationCart.ts) | 284 | 26 | 1/0 |
| [src/components/customer/TableVerificationCard.tsx](../../src/components/customer/TableVerificationCard.tsx) | 274 | 26 | 3/1 |
| [src/server/payments/service.ts](../../src/server/payments/service.ts) | 253 | 26 | 0/0 |
| [src/components/owner/settings/TableOrderingModeCard.tsx](../../src/components/owner/settings/TableOrderingModeCard.tsx) | 379 | 24 | 0/0 |
| [src/components/owner/use-owner-dashboard-data.ts](../../src/components/owner/use-owner-dashboard-data.ts) | 162 | 24 | 10/2 |
| [src/components/customer/payment/PaymentStatusPanel.tsx](../../src/components/customer/payment/PaymentStatusPanel.tsx) | 350 | 21 | 0/0 |
| [src/components/customer/order/TakeawayPickupCard.tsx](../../src/components/customer/order/TakeawayPickupCard.tsx) | 327 | 21 | 1/0 |
| [src/components/ui/Radio.tsx](../../src/components/ui/Radio.tsx) | 260 | 21 | 1/0 |
| [src/components/ui/Checkbox.tsx](../../src/components/ui/Checkbox.tsx) | 260 | 21 | 1/0 |
| [src/components/customer/order/OrderConfirmedView.tsx](../../src/components/customer/order/OrderConfirmedView.tsx) | 291 | 20 | 0/1 |
| [src/components/customer/cart/CartLineItem.tsx](../../src/components/customer/cart/CartLineItem.tsx) | 268 | 20 | 0/0 |
| [src/components/owner/settings/TakeawayQrCard.tsx](../../src/components/owner/settings/TakeawayQrCard.tsx) | 335 | 19 | 1/0 |
| [src/components/owner/orders/TakeawayPickupVerificationDialog.tsx](../../src/components/owner/orders/TakeawayPickupVerificationDialog.tsx) | 330 | 19 | 0/0 |
| [src/components/customer/CustomerShell.tsx](../../src/components/customer/CustomerShell.tsx) | 267 | 19 | 2/0 |
| [src/components/owner/OwnerShell.tsx](../../src/components/owner/OwnerShell.tsx) | 261 | 17 | 0/0 |
| [src/components/owner/OrderDetailSheet.tsx](../../src/components/owner/OrderDetailSheet.tsx) | 239 | 17 | 1/1 |
| [src/components/owner/tables/TableQrModal.tsx](../../src/components/owner/tables/TableQrModal.tsx) | 364 | 15 | 1/0 |
| [src/components/owner/menu/OwnerCategoryDialog.tsx](../../src/components/owner/menu/OwnerCategoryDialog.tsx) | 236 | 15 | 0/0 |
| [src/components/home/TableQrShowcase.tsx](../../src/components/home/TableQrShowcase.tsx) | 233 | 12 | 1/0 |
| [src/lib/mocks/ui-preview.ts](../../src/lib/mocks/ui-preview.ts) | 713 | 0 | 0/0 |
| [src/app/globals.css](../../src/app/globals.css) | 375 | 0 | 0/0 |
| [src/components/owner/OwnerTabSkeletons.tsx](../../src/components/owner/OwnerTabSkeletons.tsx) | 317 | 0 | 0/0 |
| [src/styles/theme.css](../../src/styles/theme.css) | 245 | 0 | 0/0 |

### Test and script files selected by the scan

| Source | Lines | Branching constructs | State/Effect calls |
| --- | ---: | ---: | ---: |
| [tests/integration/exclusive-session/i02-browser-acceptance.mjs](../../tests/integration/exclusive-session/i02-browser-acceptance.mjs) | 834 | 31 | 0/0 |
| [tests/integration/payments/payments.test.ts](../../tests/integration/payments/payments.test.ts) | 745 | 35 | 0/0 |
| [tests/integration/table-session-lifecycle-browser.mjs](../../tests/integration/table-session-lifecycle-browser.mjs) | 648 | 38 | 0/0 |
| [tests/unit/clean-arch-b01-hooks.test.ts](../../tests/unit/clean-arch-b01-hooks.test.ts) | 577 | 14 | 0/0 |
| [tests/ui/owner/table-session-lifecycle.test.ts](../../tests/ui/owner/table-session-lifecycle.test.ts) | 544 | 1 | 0/0 |
| [tests/ui/customer/p4-g01-takeaway-payment.test.ts](../../tests/ui/customer/p4-g01-takeaway-payment.test.ts) | 540 | 18 | 0/0 |
| [tests/integration/billing/session-billing.test.ts](../../tests/integration/billing/session-billing.test.ts) | 481 | 20 | 0/0 |
| [tests/ui/kitchen/kds-b01-kitchen-display.test.ts](../../tests/ui/kitchen/kds-b01-kitchen-display.test.ts) | 462 | 0 | 0/0 |
| [tests/integration/exclusive-session/browser-acceptance.mjs](../../tests/integration/exclusive-session/browser-acceptance.mjs) | 457 | 35 | 0/0 |
| [tests/ui/owner/daily-revenue-report.test.ts](../../tests/ui/owner/daily-revenue-report.test.ts) | 423 | 0 | 0/0 |
| [tests/ui/customer/p5-hf01-paid-receipt.test.ts](../../tests/ui/customer/p5-hf01-paid-receipt.test.ts) | 409 | 43 | 0/0 |
| [tests/ui/owner/dine-in-order-cancellation.test.ts](../../tests/ui/owner/dine-in-order-cancellation.test.ts) | 385 | 0 | 0/0 |
| [tests/integration/realtime/browser-acceptance.mjs](../../tests/integration/realtime/browser-acceptance.mjs) | 376 | 63 | 0/0 |
| [tests/ui/p3-g03-e2e-acceptance.test.ts](../../tests/ui/p3-g03-e2e-acceptance.test.ts) | 341 | 1 | 0/0 |
| [tests/ui/owner/owner-orders-p02-pagination.test.ts](../../tests/ui/owner/owner-orders-p02-pagination.test.ts) | 325 | 0 | 0/0 |
| [tests/ui/owner/p3-g02-owner-orders-fifo.test.ts](../../tests/ui/owner/p3-g02-owner-orders-fifo.test.ts) | 320 | 8 | 0/0 |
| [tests/integration/orders/orders.test.ts](../../tests/integration/orders/orders.test.ts) | 320 | 28 | 0/0 |
| [tests/ui/owner/p5-g02-owner-settlement-concurrency-ux.test.ts](../../tests/ui/owner/p5-g02-owner-settlement-concurrency-ux.test.ts) | 316 | 25 | 0/0 |
| [tests/ui/p2-g05-acceptance.test.ts](../../tests/ui/p2-g05-acceptance.test.ts) | 314 | 13 | 0/0 |
| [tests/integration/exclusive-session/i02-runtime.mjs](../../tests/integration/exclusive-session/i02-runtime.mjs) | 313 | 29 | 0/0 |
| [tests/ui/realtime/connection-ui.test.ts](../../tests/ui/realtime/connection-ui.test.ts) | 309 | 2 | 0/0 |
| [scripts/api-performance-p01-runtime.mjs](../../scripts/api-performance-p01-runtime.mjs) | 245 | 75 | 0/0 |
| [scripts/api-performance-p01-benchmark.mjs](../../scripts/api-performance-p01-benchmark.mjs) | 215 | 46 | 0/0 |
| [scripts/api-performance-p01-journeys.mjs](../../scripts/api-performance-p01-journeys.mjs) | 151 | 48 | 0/0 |
| [scripts/clean-arch-audit.mjs](../../scripts/clean-arch-audit.mjs) | 125 | 61 | 0/0 |

### Long SQL migrations

| Source | Lines |
| --- | ---: |
| [supabase/migrations/20261030000200_existing_takeaway_cash_b02.sql](../../supabase/migrations/20261030000200_existing_takeaway_cash_b02.sql) | 833 |
| [supabase/migrations/20261024001000_takeaway_payments.sql](../../supabase/migrations/20261024001000_takeaway_payments.sql) | 554 |
| [supabase/migrations/20261026000200_exclusive_table_session_i01.sql](../../supabase/migrations/20261026000200_exclusive_table_session_i01.sql) | 444 |
| [supabase/migrations/20261025000100_menu_variants.sql](../../supabase/migrations/20261025000100_menu_variants.sql) | 414 |
| [supabase/migrations/20261024001200_payment_review_queue.sql](../../supabase/migrations/20261024001200_payment_review_queue.sql) | 334 |
| [supabase/migrations/20261026000300_qr_quick_exclusive_i02.sql](../../supabase/migrations/20261026000300_qr_quick_exclusive_i02.sql) | 320 |
