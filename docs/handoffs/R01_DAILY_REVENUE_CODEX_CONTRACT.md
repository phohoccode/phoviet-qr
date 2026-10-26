# Phở Việt QR — R01 daily revenue backend contract

Date: 2026-10-27 Asia/Saigon. Backend source of truth is the existing financial ledger; this contract does not introduce a second payment authority.

## Endpoint

`GET /api/owner/reports/daily-revenue?date=YYYY-MM-DD&format=json|csv`

The owner session cookie is required. The store is derived from server-side owner membership; a client `storeId` is ignored because it is not accepted. `date` is optional and defaults to today in the store timezone. The route rejects duplicate/unknown query fields. JSON returns the `DailyRevenueReport` contract in `docs/contracts/types.ts`; `format=csv` returns UTF-8 BOM CSV from the same server result.

## Accounting semantics

- Takeaway uses one canonical successful `payments.paid_at` row joined to a succeeded `payment_intents` row. Duplicates are prevented by existing unique provider/transaction and intent constraints.
- Dine-in uses one canonical succeeded `session_settlements.settled_at` row per table session. A session with many orders contributes once; its lines are used only for attribution.
- Business dates are half-open local-time windows `[00:00, next 00:00)` converted with the store IANA timezone. Browser/UTC date is never used.
- `grossItemSales` and `quantitySold` use immutable order-line snapshots and integer VND. Cancelled orders and unpaid/pending orders are excluded.
- Category attribution currently joins the current `menu_items.category_id`. The source has no order-line category snapshot and no refund/discount/tax/service-fee/tip ledger. The response therefore sets `refundSupport=false` and emits warnings; any difference becomes `unallocatedAdjustments` and reconciliation `difference` remains zero by construction.

## Errors and privacy

`400 VALIDATION_ERROR` covers malformed dates/query; `401 UNAUTHORIZED` and `403 FORBIDDEN` cover owner access; `404 RESOURCE_NOT_FOUND` covers missing store; unexpected DB/provider failures use the existing private `500 INTERNAL_ERROR` response. The RPC is `SECURITY DEFINER`, fixed `search_path`, checks owner membership and is executable only by `service_role`. The client never queries financial tables directly.

## Known limits / handoff

No refund support exists in the current schema. Category rename/reassignment after sale can change historical grouping; this is reported explicitly and should be addressed with a future order-line category snapshot migration before claiming audited historical category accuracy. Partial payments and invoice-level adjustments are not represented and are reported as unallocated when they produce a mismatch. Staging/VPS/production deployment remains unverified.
