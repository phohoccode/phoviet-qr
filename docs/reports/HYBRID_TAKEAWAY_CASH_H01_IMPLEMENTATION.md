# H01 — implementation

2026-10-30; main at 2279ce42dd337c89860be87372082f879ff0156d. No commit, remote migration, deployment or hosted data change was performed. See [design](HYBRID_TAKEAWAY_CASH_H01_DESIGN.md) and [QA](HYBRID_TAKEAWAY_CASH_H01_QA_MATRIX.md).

## Exact source changes

| Files | Purpose |
|---|---|
| supabase/migrations/20261030000100_hybrid_takeaway_cash_h01.sql | Add order_source and immutable cash_receipts; h01_cash_paid/quote/emit/execute; guarded extensions to paid guard, order projections, claim eligibility, pickup completion guard and daily revenue |
| src/app/api/owner/takeaway/cash-orders/route.ts | Authenticated create + intent lookup |
| src/app/api/owner/takeaway/cash-orders/quote/route.ts | Authorized menu bootstrap and no-write quote |
| src/app/api/owner/takeaway/cash-orders/reconciliation/route.ts | Authorized business-day/actor cash reconciliation |
| src/server/orders/owner-cash.ts; src/lib/validations/owner-cash.ts | Flag, RPC boundary, typed faults and strict schemas |
| src/app/(owner)/dashboard/page.tsx; src/components/owner/OwnerShell.tsx; src/components/owner/orders/OwnerOrdersView.tsx | Server flag propagation and small entry in existing owner orders tab |
| src/components/owner/orders/OwnerCashOrdering.tsx | Compose existing menu/item/cart controls using authenticated adapters and isolated store/actor cart scope |
| src/components/owner/orders/use-owner-cash-checkout.ts | Quote, explicit attestation, durable Web Locks/localStorage intent and lookup/retry |
| src/components/customer/cart/CartSheet.tsx; PreCheckoutReview.tsx | Optional checkout adapter and before-review hook; owner cash copy/action, unchanged guest defaults |
| src/components/customer/order/OrderConfirmedView.tsx | Reuse confirmation for TAKEAWAY location/type |
| src/components/owner/orders/TakeawayPickupVerificationDialog.tsx; use-pickup-verification.ts; use-owner-order-actions.ts | Phone-less owner cash condition inside existing pickup controls; retain guest six-digit code path |
| src/server/orders/owner-service.ts; src/lib/validations/owner-orders.ts | Dispatch owner_cash complete command to protected cash handoff |
| docs/contracts/types.ts; src/lib/validations/orders.ts | Cash DTO discriminators and source/payment consistency validation; new error details |
| src/server/voice/event-feed.ts | Only read payment intent status from a payOS takeaway payment |
| src/components/owner/reports/DailyRevenuePaymentMethods.tsx | Recognize uppercase server CASH as cash in the existing method card |
| src/components/customer/payment/PaymentStatusPanel.tsx | Remove two already-unused destructured props to clear strict lint; rendering/runtime behavior unchanged |
| tests/integration/payments/owner-cash-h01.test.ts | Real local DB cash happy/negative/race/rollback/revenue/ACL coverage |
| tests/integration/payments/payments.test.ts | Assert the H01 owner_cash completion command cannot bypass existing QR/payOS pickup, including a paid READY order |
| tests/integration/payments/owner-cash-h01-migration.test.ts | Clean business migration chain, existing store fixture, CRLF, rollback, drift and ACL |
| tests/integration/payments/owner-cash-h01-browser.mjs | Real Chromium/Auth owner cash journey and interrupted-response recovery; only disposable local fixtures |
| scripts/h01-run.mjs; scripts/h01-baseline-ui.mjs; scripts/h01-preserve-regression-evidence.mjs | Exclusive-create timestamped command evidence with scrubbing; isolated HEAD UI comparison; archive local regenerated legacy artifacts under H01 names and retain baseline evidence |
| scripts/h01-final-audit.mjs | Read-only diff check, SHA-256 inventory and credential/JSON evidence scan without logging secrets |
| tests/ui/owner/owner-cash-h01-report.test.ts | Prevent CASH from being mislabeled as payOS in the existing method card |
| docs/reports/HYBRID_TAKEAWAY_CASH_H01_*.md; evidence/HYBRID_TAKEAWAY_CASH_H01_*.json | Required reports and execution evidence, including failed attempts |

No new package or heavy dependency. No new POS, customer checkout, guest auth, payOS webhook/renewal/reconcile implementation or dine-in assisted mode. Catalog quote mirrors existing authoritative rules because existing p4_checkout requires genuine guest/provider artifacts; it does not reuse that command with fabricated credentials.

## Migration and compatibility

Apply after 20261028000300_takeaway_payment_renewal. The migration is one transaction with 3s lock timeout. Preflight checks canonical function body hashes and transformation markers; unexpected definitions fail closed before partial deployment. Existing function replacements preserve signatures/ACLs. A mismatch requires reviewing the target's actual schema, not bypassing hashes.

The historical default guest_qr requires no synthetic cash backfill. New unique receipt/order and positive-amount/source constraints prevent ambiguous cash evidence. Receipt index supports authorized date/actor read. Deferred guards enforce evidence at COMMIT. Existing unpaid/ticketless guest orders and signed payOS processing retain their contracts. Old app versions cannot necessarily deserialize new cash DTOs, so do not enable H01 until every serving instance supports it.

Flag defaults off. Safe sequence: approved migration → compatible app everywhere with flag off → verify authorized smoke/reconciliation/claim → approve flag on. There is no owner admission override. Disable flag to stop menu/quote/create while permitting lookup/reconcile/handoff. Retain the compatible app and all financial schema/history while draining existing cash orders. Destructive down migration is unsafe once cash exists; do not delete receipts, drop guards or relabel cash as payOS to roll back.

The local stack was upgraded and exercised; the migration test also replays all business DDL into a disposable database with minimal managed-schema stubs, tests a pre-existing store, applies CRLF input, checks rollback and rejects deliberate drift. This is not a full clean Supabase-service provisioning or hosted parity claim.
