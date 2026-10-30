# H01 — release gate

**Verdict: BLOCKED for staging/production deployment; local implementation is conditionally ready for review.**

The security/transactional H01 path is implemented and measured green on the disposable local Supabase stack, including real Chromium owner interaction. The release gate cannot be marked deploy-ready because staging/production and live payOS were not run, and the repository-wide UI suite has six pre-existing failures. The full integration suite is now green after a serial rerun; no provider or hosted claim is inferred from local results.

## What is green

- Owner-authenticated CASH Takeaway uses the existing menu/cart/review surface and explicit attestation.
- Server quote, current menu revision, store admission and owner membership are authoritative.
- One transaction creates accepted order, frozen lines, immutable cash receipt, FIFO ticket, event/outbox and durable idempotency result.
- Same-key 2/5/10/20 races and 20 distinct FIFO keys pass; rollback and ACL/RLS/security negatives pass.
- Guest QR/payOS path retains provider evidence and pickup-code protection; cash handoff is narrowly owner/source/method/READY/CAS/audit gated.
- CASH and PAYOS report separately without line multiplication; actor/day reconciliation is available; cash refund/void stays blocked.
- Typecheck, strict lint after final fix, build, unit/auth/DB, 30-file/215-test integration, H01 11-test race/boundary suite, migration and isolated realtime HTTP snapshot pass.

## Preconditions before enablement

1. Apply `20261030000100_hybrid_takeaway_cash_h01.sql` to a reviewed staging database after the prior migration, with the preflight hashes passing. Never apply it to a hosted target from this worktree without the deployment approval process.
2. Deploy the compatible application with `OWNER_TAKEAWAY_CASH_ENABLED=false`; verify schema, owner membership, store gate, existing payOS webhook/reconciliation, FIFO and realtime health.
3. The local full integration suite is green in the serial evidence; before release, resolve/accept the six baseline UI failures. Run the H01 Chromium journey against staging with test fixtures and provider calls disabled or explicitly sandboxed.
4. Validate business-day timezone and cash reconciliation against an approved staging fixture; independently review receipt immutability, audit events, outbox retry and rate limits.
5. Enable the flag for one approved store, monitor, then expand only after the owner operations runbook covers physical cash, uncertain submission lookup, no re-collection, cash closeout and unsupported refund/void.

## Monitoring

Alert on `h01_cash_execute` 5xx/lock timeout, PRICE_CHANGED/OUT_OF_STOCK spikes, rate limiting, duplicate request conflicts, unresolved intents, outbox age/publish failures, cash/order/report amount mismatch, and owner handoff CAS/guard failures. Reconcile receipt amount/count by store, Vietnam business date and actor. Track CASH and PAYOS separately; never infer cash verification from a payOS intent.

## Rollback and incident handling

To stop intake, set `OWNER_TAKEAWAY_CASH_ENABLED=false` and keep the compatible app serving lookup/reconcile/handoff. Preserve orders, receipts, events and operation_requests for audit and recovery. For an unknown response after physical collection, use the original requestId lookup/retry; never collect again or generate a new key. Do not delete or mutate receipt rows, relabel them as payOS, drop commit guards, or run a destructive down migration. Existing guest payOS/dine-in operations continue through their original paths.

## Remaining risks / explicit gaps

Hosted schema drift, staging Auth/cookie/Origin behavior, production pg_cron/realtime delivery, cash-specific browser private-WS/voice dedupe, a forced H01 publisher outage, real payOS renewal/webhook/provider behavior, production rate limits and accessibility/pixel review are unmeasured. Cash refund/void policy is intentionally absent. The browser evidence contains one expected `ERR_FAILED` console entry from the test's deliberately aborted HTTP response; the server commit and exact lookup were independently verified. These gaps are why the verdict remains BLOCKED/CONDITIONAL.
