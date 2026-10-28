# Takeaway payment QR expiry and renewal

Date: 2026-10-28. Scope: customer checkout and order tracking.

## Findings

1. `handleExpiredRefresh` called `handleCheckStatus`, which only fetched the existing order. HTTP 200 meant the read succeeded; it did not create a new payment. The old intent, provider reference and expiry remained unchanged. In checkout, the alternate callback returned the customer to the cart instead of displaying a new QR.
2. Local expiration was keyed only by intent ID. A replacement deadline on the same intent could retain the expired flag. A cached payment-instruction response could also mask newer instructions from the parent order snapshot.
3. The QR countdown could reuse the previous deadline's zero value on the first render after the deadline changed. It also rounded down, hiding a QR up to a second before the server deadline.
4. Worker-confirmed expiration cancels the unpaid order. Order tracking previously displayed its generic cancelled screen, losing the payment renewal action.

## Implementation

- Added `POST /api/public/payments/:intentId/renew`, with origin checks, guest capability validation, private response headers and a service-only database RPC.
- Added forward migration `20261028000300_takeaway_payment_renewal.sql`. The existing schema has one intent per order. Renewal therefore creates a replacement unpaid order and a new intent/reference using the original items, variants, options, quantities and notes; the customer is routed directly to its payment screen.
- A unique source-intent mapping and the existing store/intent/order lock order make concurrent clicks, multiple tabs and lost-response retries reuse one replacement. The API never rewrites or extends the old provider reference.
- Reused checkout validation for store admission, availability, capacity and prices. A price change rolls back the new checkout rather than silently charging a different amount. Existing provider evidence or unprocessed webhook evidence blocks renewal with `PAYMENT_REVIEW_REQUIRED`.
- Provisioning uses the existing durable provider lease. The new screen polls until QR instructions arrive; a hosted checkout URL remains a scannable fallback when the provider omits its QR payload.
- Scoped local expiration by order, intent and deadline; stopped older instruction snapshots overriding authoritative QR data; reset countdown immediately for a new deadline and expire only at the actual deadline.
- Added an in-flight guard, cancellation on unmount, visible retry errors, and a renewal action for worker-expired orders.

## Verification

- Full unit suite: 33 files, 239 tests passed, including renewal cancellation on unmount.
- Customer payment/pickup UI: 61 passed across three files.
- Full payment integration: 37 passed. A subsequently added pending-webhook regression also passed separately; all four renewal cases passed together.
- Integration cases cover new reference/intent/expiry, concurrent renewal, provider provisioning, late payment on the old reference, valid intent reuse, foreign and expired grants, service-only RPC ACL, price-change rollback, unavailable items, paused admission and unprocessed payment evidence.
- Browser evidence: `docs/reports/evidence/TAKEAWAY_PAYMENT_RENEWAL_BROWSER.json`.
- Production build and Chromium: passed for countdown-expired QR, worker-expired QR, delayed QR provisioning, hosted checkout QR fallback, reload, and HTTP auth/origin/query rejection. The browser used a real secure guest cookie through a local HTTPS proxy; payOS HTTP responses were signed local fixtures.

## Rollout

The migration was applied only to local Supabase. Apply the forward migration to the intended deployment database before deploying the matching API/UI. No hosted migration, deployment, ENV modification or real payOS call was performed for this fix.
