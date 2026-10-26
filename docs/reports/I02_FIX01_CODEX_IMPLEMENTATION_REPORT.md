# I02 FIX01 Codex implementation report

## Result

FIX01 is complete on the verified local Supabase/Docker target. The broad integration baseline had 43 failures; the final rerun is 28 files / 181 tests / 181 passed. No linked, staging, VPS or production database was changed.

## Backend and harness changes

- `supabase/migrations/20261026000500_fix01_menu_projection.sql` is a forward-only, preflighted projection repair. It restores owner `imagePath` and `archivedAt` while retaining variants/options and existing Storage RLS/path fences.
- The Realtime HTTP harness installs the existing named `supabase/operations/realtime_scheduler.sql` on a fresh local stack. It does not add a second publisher or increase observation timeouts.
- Billing/order fixtures now establish claims through real accepted orders and valid `order_requests`; stale pre-I01 multi-guest and auto-close expectations now exercise one holder plus explicit owner close.
- Payment C04 uses independent real sessions/QR grants for 50 dine-in principals; checkout stress snapshots the pre-existing queue.
- `TableBillSettlementSheet.tsx` removes an impossible dead comparison only needed for type safety.

## Safety

I02 remains exclusive: QR resolve/authorization does not claim; the first accepted order claims one guest context; losing contexts receive safe domain errors and cannot read private orders/bills/receipts. Paid checkout remains occupied until explicit `close`. Existing ACL migration grants only immutable location-policy evaluation, not business RPCs or mode updates. All SQL changes were applied locally only.

## Limits

VPS/Nginx deployment and hosted scheduler health were not remotely verified. Production rollout remains NO-GO until migration, scheduler, webhook and rollback preflight are authorized and evidenced.

## Related evidence

`docs/reports/evidence/I02_FIX01_broad_integration_after.json`, `I02_FIX01_PAYMENT_DIAGNOSIS.json`, `I02_FIX01_REALTIME_DIAGNOSIS.json`, `I02_FIX01_storage_runs.json`.
