# R01 daily revenue — Codex implementation report

## Implemented

- Added forward-only migrations `20261027000100` through `20261027000500` (the later migrations correct the function body from the earlier local-only attempts without rewriting applied history). The final `r01_owner_daily_revenue(jsonb)` RPC is read-only over existing `payments` and `session_settlements` authorities.
- Added typed `DailyRevenueReport`, strict date/format validation, owner-only API route, server-side CSV export with UTF-8 BOM and CSV-injection escaping.
- Added local integration evidence for paid dine-in settlement, empty day, invalid/cross-store access, CSV export, and takeaway paid_at crossing midnight.

## Audit findings

Canonical money sources are `payments.paid_at` for takeaway and `session_settlements.settled_at` for dine-in. Existing idempotency and unique constraints protect duplicate webhook/payment rows. There is no refund ledger, no invoice-level adjustment ledger, and `order_items` has no category snapshot. These are surfaced as warnings rather than invented values.

## Verification

`tests/integration/reports/daily-revenue.test.ts`: 3/3 pass against local Docker PostgreSQL. `npm run typecheck`: pass. `npm run lint`: pass. `supabase migration list --local`: all R01 migrations through `20261027000500` applied locally. No linked/hosted/production writes occurred.

## Release decision

LOCAL PASS for this contract and evidence. STAGING/PRODUCTION NO-GO until a real deployment is authorized, category-history/refund policy is resolved, and hosted data is validated against the payment ledger.
