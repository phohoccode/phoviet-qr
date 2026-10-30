# H01 legacy backend cleanup

The cleanup was performed after B02 local verification, with UI ownership left to Gemini.

## Removed

- `src/server/orders/owner-cash.ts` — independent menu quote/create client service.
- `src/app/api/owner/takeaway/cash-orders/quote/route.ts` — replaced by a no-write compatibility response while the existing UI caller is retired.
- `tests/integration/payments/owner-cash-h01-browser.mjs` — browser flow for creating a new owner-assisted order.
- `scripts/h01-baseline-ui.mjs`, `scripts/h01-final-audit.mjs`, `scripts/h01-preserve-regression-evidence.mjs` — H01 active orchestration scripts; immutable evidence remains.

## Retained by design

`supabase/migrations/20261030000100_hybrid_takeaway_cash_h01.sql`, `cash_receipts`, historical evidence, `legacy-owner-cash.ts`, H01 lookup/handoff/reconciliation, owner `owner_cash` completion type and historical tests remain because applied migrations and existing owner-assisted rows must be readable and handoff-safe. `h01_cash_execute` no longer accepts `menu`, `quote` or `create`; the quote helper is dropped by B02 forward migration. The compatibility route performs no quote or write and is temporary until Gemini removes the old UI caller.

## Verification boundary

`rg` shows no active server caller for `createOwnerCash`, `quoteOwnerCash` or the deleted H01 browser flow. B02 endpoints use the existing order, intent, cash receipt, FIFO, outbox, pickup and revenue modules. No UI JSX/CSS was changed by this cleanup. No production database or migration history was deleted.

Final verification passed: 21 focused B02/H01/migration tests, 82 selected backend regression tests, 69 auth tests, 244 unit tests, route generation, TypeScript, strict lint and production build. Counts overlap; exact artifacts are listed in [QA matrix](CASH_BACKEND_B02_QA_MATRIX.md).

`src/lib/validations/owner-cash.ts` retains the legacy UI request/quote DTOs because the Gemini-owned client still imports them; lookup and reconciliation schemas remain active historical contracts. The dashboard flag `OWNER_TAKEAWAY_CASH_ENABLED` controls that legacy UI entry only and cannot recreate orders after this migration. Remove its UI wiring and obsolete DTOs when Gemini removes those callers. B02 does not use this flag. The GET lookup and reconciliation routes remain deliberate historical endpoints; the old POST creator is absent.
