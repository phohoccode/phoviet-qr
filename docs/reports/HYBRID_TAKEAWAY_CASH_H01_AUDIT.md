# H01 — repository audit (2026-10-30)

Baseline: `main`, `2279ce42dd337c89860be87372082f879ff0156d`; `git status --short` empty. No AGENTS.md found in repository/ancestor locations. B01/P01 release reports read; preserve their settings, lifecycle, renewal, private Broadcast and accounting contracts. No hosted SQL or deployment authorized. Local Docker Supabase is running; latest applied migration is `20261028000300_takeaway_payment_renewal`.

## Current call graph and authorities

Guest: `CustomerQRContainer → createCartStore/usePresentationCart → MenuPreviewSection/ItemDetailSheet → CartSheet → PreCheckoutReview/useDineInCheckout → POST /api/public/orders → createCustomerOrder → p4_checkout`. This creates an unpaid `pending_payment` order, frozen `order_items`, `payment_intents` and `takeaway_requests`, without a FIFO ticket. Provider provisioning is asynchronous. Signed webhook / durable reconciliation invokes `p4_ingest → p4_process`: immutable `payments` + succeeded intent + `p3_next_ticket` + accepted order/events/outbox in one transaction. Renewal uses `p4_renew_payment`.

Owner: `/dashboard → OwnerShell → OwnerOrdersView → useOwnerOrdersQuery/useOwnerOrderActions → owner routes → requireApiOwner/verifyOwner → p3_owner_orders_execute`. Claim locks store then the oldest eligible order (service_date, ticket_no, id); no SKIP LOCKED. Ready uses version CAS. Takeaway complete invokes `completeTakeawayPickup → p4_pickup_execute`; Quick PIN is an independent existing protected path. Dine-in has separate session settlement/receipt lifecycle.

Pricing: `menu_items`, active category, `menu_item_variants` and `menu_item_options`; `p4_checkout` in `20261025000100_menu_variants.sql` validates availability and freezes line snapshots. No consumable stock counter exists: availability is boolean. Menu writes lock store first and change `stores.menu_revision`. Ticket authority is `ticket_counters/p3_next_ticket`, not a separate queue table. Orders are the queue. `p4_paid_guard` enforces ledger evidence at commit. `p3_order_guard` freezes order scope/amount/ticket. Payments are immutable, payOS-only and require a real inbox FK; they cannot represent cash honestly.

Admission: `stores.accepting_orders AND accept_takeaway`, checked under `FOR NO KEY UPDATE` by p4 checkout. Realtime policy `owner_enabled` concerns transport, not ordering authorization. No owner admission override is introduced. `p4_order_payment_held` excludes reconciliation holds. `p4_emit` and existing outbox triggers create authorized hints; clients refetch authority. Revenue `r01_owner_daily_revenue` (latest `20261027000700`) uses payments.paid_at / session_settlements.settled_at with store timezone, category snapshot joins and refundSupport=false.

## Reuse / fit-gap

| File/function | Role | Reuse? | Required change | Invariant |
|---|---|---|---|---|
| customer/MenuPreviewSection, ItemDetailSheet | menu/search/variants | Yes, unchanged | compose inside owner orders | no guest cookies or PIN guards |
| features/cart, cart/usePresentationCart | quantities/options/review | Yes | authenticated alternate data adapters | isolated owner cart scope; no public calls |
| CartSheet / PreCheckoutReview | cart and checkout presentation | Yes | injectable checkout and explicit cash label/action | guest defaults unchanged |
| requireApiOwner, checkOrigin, readJson, withApiTrace | boundary | Yes | dedicated bounded owner route | derive store/actor server-side |
| p4_checkout | guest checkout/payment | Leave unchanged | cash command validates same catalog rules separately | no fake provider evidence |
| p3_next_ticket / owner claim | FIFO | Yes | extend paid eligibility narrowly | same store lock/counter/ordering |
| p4_paid_guard / order projection | financial invariant/DTO | Extend | scoped cash source and immutable receipt | guest still requires verified payOS |
| complete route / pickup dialog | handoff | Yes | explicit cash-only branch with CAS/audit | QR pickup code retained |
| r01_owner_daily_revenue | accounting | Extend | union cash receipt source once | existing timezone/refund rules |

## Proposed flow / schema

Owner orders entry → shared menu/cart/review → authenticated server quote (no order writes) → physically receive cash → explicit attestation → dedicated owner command → one transaction: membership + stable intent lock + store/admission + current catalog/quote checks + accepted order/frozen lines + immutable cash receipt + existing FIFO ticket + outbox + durable intent result. Lookup uses original intent after uncertain outcomes. No phone/guest credential is generated. Ready cash order completes through an owner-only audited conditional branch.

Add order_source with historical default guest_qr (no payment-history rewrite), immutable cash receipt table with unique order, store/order FK, actor, time, amount and attestation type. Reuse operation_requests for intent/result and payload fingerprint. Add commit-time cash evidence guards; keep payOS constraints. Cash cancellation/refund is blocked because no refund ledger/policy exists. Reports expose CASH/PAYOS separately and receipt actor/day reconciliation.

Compatibility: public API request shapes, guest auth/QR/PIN, payOS intent/inbox/ledger and renewal unchanged; existing dine-in DTOs/settlement unchanged; owner list/ready/claim preserve CAS/idempotency; guest summary keys unchanged. Cash DTO adds a distinct payment kind and source only for new cash orders. New migration must precede compatible app, then enable entry. Roll back by disabling entry/reverting app only after draining cash orders; never delete receipts/orders or remove paid guards. Unexpected catalog drift must fail migration closed.

Risks: atomicity requires real DB tests, not route mocks; local existing-schema upgrade and clean replay both required. Network ambiguity must retain durable key and lock cart, with explicit cash-already-collected wording. Refunds, hosted parity/live provider, production scheduler/HTTPS and full accessibility remain separate gates. Out of scope: assisted dine-in, new POS/menu/cart, auth rewrite, refund policy, owner override, deployment/hosted mutations.
