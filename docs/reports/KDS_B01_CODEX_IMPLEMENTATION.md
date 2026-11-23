# KDS B01 implementation report

## Delivered

- Added `kds_devices` with store scope, expiry and revocation. The database rejects owner principals from this device path.
- Added trusted startup bootstrap with `KDS_BOOTSTRAP_*` environment variables. It creates a confirmed dedicated Auth user and grants the configured store without exposing a provisioning endpoint to browsers.
- Added authenticated `kds_b01_execute` snapshot and authorization RPCs. The snapshot reads all `preparing` rows for one store in one MVCC statement, joins immutable item snapshots and sorts by claim event time with FIFO tie-breakers.
- Added `/api/kitchen/auth`, `/api/kitchen/snapshot` and `/api/kitchen/realtime/authorization`. Device credentials use a separate `pv-kitchen-auth` HttpOnly cookie. No service-role key reaches the browser.
- Added kitchen-only private Broadcast topics. The existing outbox publisher emits minimal invalidation envelopes after commit for claim, ready and cancellation from `preparing`.
- Added the kitchen snapshot hook and a transport that reuses the existing reconnect, visibility, polling, deduplication and full-snapshot reconciliation controller.
- Added local PostgreSQL, HTTP and Realtime tests covering simultaneous claims, multiple preparing orders, ready out of order, C01 cancellation, reconnect, fallback polling, cross-store access and revoked or expired devices.

## Root cause and compatibility

The former queue RPC already serialized strict FIFO claims under the store gate and did not limit `preparing` to one row. The missing capability was a read model and private device audience. The migration is additive. Existing owner commands, P02 pagination, C01 audit, settlement, payment review and cash confirmation remain on their existing routes and RPCs.

The migration is applied to the local Supabase instance only. No production migration, deployment, commit or push was performed.

## Query evidence

`EXPLAIN (ANALYZE, BUFFERS)` for 71 preparing rows and 142 lines completed in 3.313 ms on the local PostgreSQL 17 instance. PostgreSQL chose the existing store/date/ticket index and filtered status, used the existing event index for claim lookups, hash-joined the item rows and sorted the final 71 rows in 55 kB. The added partial index targets stores with greater numbers of other statuses. The measurement excludes HTTP and is specific to the local fixture.

## Gemini integration

Mount `useKitchenSnapshot` in the kitchen display and render `snapshot.orders` in server order. Show the connection state from the hook and use the existing owner screen for all order commands.
