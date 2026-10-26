# CLEAN CODE A01 — Implementation report

## Batch 1 completed

The refactor is non-breaking and preserves the existing API, error codes, DB semantics, ordering behavior, payment behavior and UI layout.

### Changes

- Added `dailyRevenueReportSchema` at `src/lib/validations/daily-revenue.ts`. It validates dates, timestamps, VND integer bounds, category/channel/payment rows and the current explicit `refundSupport=false` contract.
- `src/server/reports/daily-revenue.ts` now fails closed with `INTERNAL_ERROR` when the service-role RPC returns a malformed report instead of trusting a cast.
- `src/features/owner/daily-revenue-client.ts` now accepts only the two server channel values and uses a typed `satisfies` result.
- `src/components/customer/MenuPreviewSection.tsx` now uses a named compatibility predicate for `active`/`available` instead of an undeclared-field cast.
- `src/components/customer/ItemDetailSheet.tsx` now declares the actual `CartResult | void` callback contract and consumes its discriminated error result directly.
- Added `tests/unit/daily-revenue-validation.test.ts` with valid-shape, malformed-money, invalid-channel and unsupported-refund cases.

Diff: 5 tracked source files changed, 68 insertions and 11 deletions, plus 1 new test file. No migration, environment, deployment, remote DB, or production file was changed.

## Preserved invariants

The refactor does not alter QR resolution, PIN/QR Quick policy, first-order claiming, FIFO ticket allocation, checkout/close transitions, payOS verification, webhook deduplication, receipt scope, Realtime transport, Storage ACL, API paths, HTTP codes, response labels, or business-date calculation.
