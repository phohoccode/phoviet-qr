# TET QR QUICK + EXCLUSIVE I02 — rollout runbook

No production migration or deployment was performed. The linked ref is `ttolcfdaqgezbjadgtnk`; classify it and reconcile its migration history before any apply. Never reset, seed, overwrite unknown functions, or run the local migration against a live target.

## Local/staging validation

1. Snapshot schema, function bodies/config, RLS/ACL, active sessions, settlement/receipt counts and outbox lag.
2. Apply migrations through the reviewed pipeline, including `20261026000300_qr_quick_exclusive_i02.sql` and `20261026000400_i02_location_constraint_acl.sql`. Preflight must pass; a drift error is a stop condition. The second migration preserves authenticated owner name edits through the pure location CHECK validator without granting mode/location writes.
3. Run `node tests/integration/exclusive-session/i02-runtime.mjs`, `node tests/integration/exclusive-session/i02-http.mjs`, `node tests/integration/exclusive-session/i02-browser-acceptance.mjs`, lint, typecheck, unit/auth and relevant DB/integration tests. These scripts deliberately target local loopback; adapt only a reviewed copy for an approved disposable staging target. Record raw exit codes and evidence paths. Current local I02/browser and DB suites pass; the broad integration suite still has 44 failures and is a release blocker.
4. Verify `stores.table_entry_mode` defaults to `PIN_REQUIRED`, `table_sessions.effective_table_entry_mode` and `entry_location_policy` snapshot correctly, audit rows are scoped, and only service-role RPCs execute.
5. Confirm one live session per table, no claim before first valid order, exactly one race winner, B privacy, QR rotation/inactive/closed handling, rate-limit headers and no token/PIN/PII logs.

## Enablement

Keep existing stores in PIN_REQUIRED. After deploy, owner reads settings, chooses QR_QUICK or GPS mode, acknowledges static-QR remote risk and supplies a reason. The setting applies to sessions opened after the change. To enable quickly, use a controlled store/table canary, monitor 409/429/5xx and p95 latency, then expand. QR_QUICK_WITH_LOCATION requires a reviewed lat/lon/radius/accuracy policy; it does not prove presence.

## Safe disable and checkout

Owner can set `acceptDineIn:false` to stop new authorization/orders immediately; this preserves existing claims, bills and recovery. Setting mode back to PIN_REQUIRED affects new sessions. Paid is still occupied. The owner must run `close` after successful settlement, zero outstanding orders and explicit confirmation; only then is the table released and the existing receipt proof minted. Never unlock on browser close, timeout, cancellation or a paid flag alone.

## Rollback/incident

Before commit, a failed migration rolls back transactionally. After commit, do not drop columns or edit an applied migration. Revert the app only with the database contract still enforced, or pause dine-in admission and ship a reviewed forward fix. If preflight fails, stop and reconcile. If contention or data-isolation alarms fire, disable dine-in admission, preserve the session, inspect outbox/RPC/error metrics, and use owner-mediated recovery for lost devices. Never expose holder hashes/challenges or retry a losing order under a new cookie.

## Monitoring and authorization

Monitor `TABLE_IN_USE`, `GUEST_GRANT_EXPIRED`, `SESSION_CHECKOUT_PENDING`, `LOCATION_*`, 409/429/5xx, close/receipt failures, outbox publication, lock waits/deadlocks, hot-table p95 and receipt denials. Log only codes, store/table/session opaque IDs approved for operations and latency buckets; never raw cookie/PIN/location/PII. Production change requires target classification, migration review, staging evidence and explicit operator authorization. Current verdict remains **NO-GO** for production.
