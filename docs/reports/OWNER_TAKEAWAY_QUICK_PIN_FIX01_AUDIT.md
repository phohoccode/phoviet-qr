# OWNER TAKEAWAY QUICK PIN FIX01 — source audit

Audited 2026-10-28 against `fa5ad88`, before implementation. Target: source and local disposable database/API only. No linked/hosted deployment, push or production mutation.

## Baseline and ownership

Initial worktree contained 21 documentation deletions from the requested docs cleanup. Preserve them. No application source changes were present. Baseline `npm run typecheck`: exit 0; targeted unit tests (`pickup.test.ts`, `orders/owner-orders.test.ts`): 2 files, 8 tests, exit 0. Lint was started separately and its final result is recorded in QA.

Owned files: server pickup configuration/verifier/service, instrumentation, additive pickup RPC migration, `.env.example`, relevant tests and the four FIX01 reports. Existing form, text, layout, payment/FIFO/ledger, table PINs and customer authorization remain outside implementation scope.

## Existing flow and trust boundary

`TakeawayPickupVerificationDialog` -> `usePickupVerification` -> `useOwnerOrderActions.handleConfirmTakeawayPickup(order.id, order.version, requestId, pickupCode)` -> `POST /api/owner/orders/[id]/complete` -> `requireApiOwner`, `checkOrigin`, `noQuery`, strict `completeOrderInput` -> `completeOwnerOrder` -> `completeTakeawayPickup` -> service-role-only `p4_pickup_execute('complete', ...)` -> `orders` + `pickup_credentials` + `operation_requests` + `order_events`/`outbox_events` -> normal owner refresh/private tracking polling or authorized realtime invalidation.

Authoritative source references (function names are stable even if edits move lines):

- `src/components/owner/orders/TakeawayPickupVerificationDialog.tsx:190`: existing six-character text input, numeric keyboard and leading zero support. The dialog receives a selected `OrderDetail`.
- `src/components/owner/orders/use-owner-order-actions.ts:238`: completion uses that order's explicit ID/version; no lookup or automatic selection by PIN.
- `src/app/api/owner/orders/[id]/complete/route.ts:11`: Auth precedes same-origin/body validation and service call. Request body supplies no owner/store or privilege flag.
- `src/server/auth/verify-owner.ts:16`: remote Auth `getUser`, then RLS-protected membership lookup binds owner/store.
- `src/lib/validations/owner-orders.ts:7`: discriminated strict schema permits only requestId/version/type and exactly six ASCII digits for takeaway. Dine-in rejects pickup fields.
- `src/server/pickup/service.ts:139`: completion reads the credential key ID in the authenticated store and sends an order/store/actor/request/version-bound HMAC fingerprint and per-order verifier; never raw input to DB.
- `supabase/migrations/20261024001300_pickup_alias_resolution.sql:18`: current executor; local catalog fingerprint `7c86603159699872946cc1625f510289` confirmed. Only service_role can execute. Invoker privileges, RLS and search_path/lock timeout remain in force.

## Credential, transaction and throttling audit

Customer credential is per-order: HMAC-SHA256 verifier with store/order domain binding plus AES-256-GCM encrypted delivery; independent keyrings. Issued only after authoritative succeeded intent and matching immutable ledger, unique order PK, valid for 24 hours from acceptance. Buyer-only scoped tracking decrypts delivery; normal owner lists/order detail expose no credential. GET cannot mint/recover it; trusted recovery worker does.

Executor checks membership before replay and again after store lock; locks store -> payment intent -> order -> credential. It requires takeaway, READY, succeeded payment, no reconciliation hold, matching ledger amount, current version, matching credential key, unconsumed/unexpired credential. Completion and credential consumption are guarded by deferred constraints. One transaction writes one order event, existing outbox event and stored command result. Same-key/same-fingerprint retry replays; altered payload conflicts; different-key repeats cannot complete twice.

Existing shared PostgreSQL counters: actor command cap 60/min; actor verification cap 10/min across orders/IP/requestIds; credential locks after five failures for 15 minutes. Fresh request IDs or IP changes cannot reset the actor key. Failed results are idempotently stored; same-key failure replay does not increment again. The six-digit PIN adds no alternate route around these caps. Trusted ingress IP handling elsewhere only accepts overwritten proxy headers; this change does not trust a client-supplied IP or invent another identity.

## Minimal decision

Add optional fail-closed ENV verifier only in the authenticated owner takeaway completion service. Send a server-computed boolean to the existing service-role RPC and OR it with the customer proof comparison at the final credential check. All prior eligibility/expiry/lock/idempotency checks stay shared. Add a forward-only definition patch with exact baseline preflight; never edit applied migrations. No raw configured PIN or copy of it in DB. Existing HMAC command fingerprint binds the entered candidate without revealing it. A collision with the customer code still follows one transaction/event.

Public/customer tracking, webhook, table verification, dine-in, login and recovery never invoke the ENV verifier. Anonymous/authenticated roles cannot call the privileged RPC. Strict owner schema rejects a forged bypass flag. An owner in another store gets no order match or mutation. This preserves the existing service-role trust model; possession of the service-role secret is already a trusted backend capability.

## Existing UI retry observation

The existing hook retains one request ID through rejected attempts, including after editing the code. Its backend contract intentionally rejects a different fingerprint on the same key. Browser acceptance must check correction/retry behavior; any necessary fix is invisible intent wiring only, with no form/copy/layout change. Uncertain network outcomes must retain the original command key and payload.
