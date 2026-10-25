# SYSTEM FIX 03 — Observability & Incident Runbook

## Logging contract

`withApiTrace` creates one UUID per request, returns it as `X-Request-Id`, and keeps it through the AsyncLocalStorage boundary used by `traceEvent`. Request entries allow only timestamp, level, service, event, correlation ID, method, status/status class, duration, bounded operation name and short deploy version. Internal failure compatibility logs retain only event and correlation ID. Auth logs accept fixed event names only.

Never log service keys, cookies, bearer values, PIN/pickup/QR credentials, payment signatures or bodies, user identity, full bills, GPS, SQL parameters or provider responses. Client errors remain sanitized `INTERNAL_ERROR` responses.

## Metrics catalog

The new `src/server/security/metrics.ts` counters are bounded and low-cardinality: `api_requests_total`, `api_errors_total`, `payment_reconcile_failed_total`, `outbox_publish_failed_total`, `receipt_read_denied_total`, and `supabase_timeout_total`. Units are counts since process start. There are no user/order/payment IDs as labels and no database write per request. This is **code-only diagnostic instrumentation**, not a durable provider metric or alert.

The operational metrics that still need a verified read-only dashboard/query are: oldest pending payment inbox age, failed inbox age, outbox oldest pending age/retry count, publisher runs/errors, auth denied/rate-limit aggregate, receipt audit growth, scheduler runs and Supabase timeout/pool health. FIX 01 owns scheduler health; FIX 02 owns query/retention decisions.

## Safe incident playbooks

### Payment reconciliation or callback backlog

Symptom: pending/failed inbox age increases. Read-only: verify target identity, inspect `payment_webhook_inbox` state/received age and `payment_intents` pending age using the FIX 01 diagnostic SQL. Confirm one scheduler owner and recent run logs. Recovery: authorized operator reruns the bounded authenticated reconcile endpoint or restores the named scheduler. Confirm age decreases and duplicate webhook remains idempotent. Stop if target is unclear, provider status is unavailable, or a payment would need manual marking; never mark paid from UI/redirect.

### Realtime/outbox lag

Symptom: owner Broadcast is stale and polling fallback rises. Read `realtime_delivery_health()` and pending outbox age on the verified DB; check named pg_cron jobs and run details. Recovery is limited to restoring the approved publisher job or leaving fallback enabled. Do not delete events or create a second publisher. Confirm published/skipped/error counts and private-channel scope.

### Receipt audit spike or access denial

Symptom: denied/expired receipt reads rise. Inspect aggregate counts and audit growth only; do not export browser proof hashes. Verify session/TTL policy and tenant scope. Recovery is policy/configuration review; do not delete financial/order evidence or bypass receipt expiry.

### Auth abuse/rate limiting

Symptom: aggregate owner auth failures increase. Verify Supabase Auth quota and proxy/WAF policy in the provider console with the operator. Compare safe event counts; never use email, raw IP, cookie or password as a label. This repository does not claim an app throttle and does not bypass provider controls.

### Supabase timeout

Symptom: sanitized API errors and `supabase.timeout_total` rise. Verify target, provider status, query timeout and pool indicators read-only. Retry only through existing bounded worker behavior; stop before schema mutation, reset, seed or credential rotation.

Every playbook requires target verification, an authorized recovery owner, confirmation after recovery and a stop condition. Alert thresholds, recipients and provider queries are **PROPOSED/NOT CONFIGURED** in this repository.
