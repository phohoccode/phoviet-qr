# SYSTEM ACCEPTANCE A02 — Security & Payment Gate

## Tenant and guest isolation

Source boundaries are present: owner routes use `requireApiOwner`/membership checks; service-role clients are in `server-only` modules; sensitive RPCs are revoked from `anon`/`authenticated`; local catalog confirms RLS on `orders`, `outbox_events`, `payment_intents`, `payment_webhook_inbox`, `session_receipts` and `session_receipt_access`, and the inspected RPCs grant execute only to `service_role`. The local read-only health snapshot has zero pending outbox/inbox/intents/audit rows.

This is **not a complete A02 tenant PASS**. The local DB contains seven versions not present in source and lacks source migration `20261025000800`; full current integration failed. Owner A/B, guest A/B, revoked/expired receipt, Storage ACL and private-channel negative tests therefore remain **BLOCKED** for a reconciled target.

## Payment and FIFO gate

The current source preserves server-side payment authority: signed PayOS parsing and amount/currency/account validation are in `src/server/payments/payos.ts`; reconciliation secret checks are in `src/server/payments/service.ts:179-229`; the internal route is bounded and authenticated at `src/app/api/internal/payments/reconcile/route.ts:9-24`. The local HTTP smoke PASS covered synthetic signed duplicate/replay behavior, payment review hold, FIFO/pickup gates and completion replay with no provider network.

The following critical proofs are **NOT RUN/BLOCKED**: provider sandbox registration, invalid signature/amount/account/currency against the provider, late/out-of-order callback, scheduler execution, settlement race on a reconciled DB, and live payment return. No paid state was manufactured to obtain a PASS.

## Receipt and capability gate

Closed-session receipt code creates immutable snapshots and separates receipt capability from the ordering grant (`20261024001600_closed_session_receipts.sql:27-60,81-92,115-120`). Read audits are written (`:209-229`) but retention is not approved or automated. TTL/revocation behavior is source-tested historically but not a current reconciled DB acceptance. No receipt/order/financial data was deleted.

## Security header and secret gate

FIX03 source policy is Report-Only by default (`src/config/security-headers.ts:15-61`). HSTS requires explicit production/HTTPS flags and is not enabled. No hosted response, proxy/CDN header source, CSP violation telemetry, or production deployment was verified. Static client scan found no configured secret names in `src/components`, `src/features`, `src/app`, `public` or existing `.next/static`; server-only imports contain privileged clients as intended. This is source evidence, not a production bundle proof.

## Rollback and operator stop conditions

Do not enable `OWNER_REALTIME_ENABLED`, DB `owner_enabled`, CSP enforce or HSTS until target classification and the respective smoke matrix pass. Disable the named scheduler/flags through the owning control plane, preserve orders/payments/outbox/receipt evidence, and revert code via a reviewed commit. Never mark a payment paid from frontend/redirect, delete queues, reset the DB, disable RLS or rotate secrets from an unclassified target.
