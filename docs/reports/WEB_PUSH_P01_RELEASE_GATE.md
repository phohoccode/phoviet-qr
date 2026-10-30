# Web Push P01 — release gate

2026-10-30. **BLOCKED for staging/production enablement.** Codex backend/database/transport/SW/worker implementation is locally verified; end-to-end acceptance is incomplete. This verdict is a release assessment, not authorization to deploy. No push, merge, deployment or hosted migration was performed.

Evidence availability warning: concurrent cleanup removed earlier P01 raw JSON evidence at 08:26 UTC. Historical linked results must be re-established or recovered before release; the latest artifact/link audit fails. Newly observed local config/worker behavior does not replace the missing full acceptance matrix.

Read [implementation](WEB_PUSH_P01_CODEX_IMPLEMENTATION.md), [QA evidence](WEB_PUSH_P01_CODEX_QA_MATRIX.md), locked [API contract](../handoffs/WEB_PUSH_P01_API_CONTRACT.md) and [Gemini follow-ups](../handoffs/WEB_PUSH_P01_CODEX_UI_REVIEW.md).

| Acceptance | Verdict |
|---|---|
| Secure owner/store/device association, encrypted capability, RLS, multi-device lifecycle | TESTED locally; UI reconciliation and real-device acceptance pending. |
| Transaction-based dine-in/payOS/cash policy and retry dedupe | TESTED locally; no push financial writer; cash pending never paid/FIFO. |
| Closed-tab push and authenticated click into dashboard | PARTIAL: final owner-browser E2E and Edge provider transport observed a real provider notification with all origin tabs closed, and owner UI enable/reload/disable passed. Browser remained running/debugger attached; Chrome subscribe timeout, OS display and native click/auth continuation remain unverified. |
| Existing payOS/FIFO/Realtime/voice/revenue behavior | Scoped regressions passed (289 unit, 73 auth, 101 business). No production behavior claim. |
| Push failure cannot lose an order | TESTED locally: durable source outbox and existing order remain, dispatcher error retries independently. |
| Full lint and UI contract lifecycle | PARTIAL: full lint/typecheck/build and focused Web Push/cash UI pass; complete UI suite remains 483/488 and behavioral hook lifecycle tests are still missing. |
| Docker build/assets/worker, migration rollback, evidence | TESTED locally. Owner-browser evidence and final artifact checks are recorded; actual staging routing, secrets and provider egress remain unverified. |
| Current public `phoviet.work` P01 assets | BLOCKED: read-only audit found `/sw.js` 404 and old manifest without P01 scope/start_url/id. This is evidence of an undeployed P01 revision, not a permission to deploy. |

## Required work before enablement

1. Gemini resolves the remaining VAPID check before re-POST, disable persistence across remount, bounded lastVerified refresh and real permission timing. Re-run full UI tests and add behavioral hook lifecycle tests. Full lint/typecheck/build and focused P01 UI tests now pass; the owner-browser E2E covers the main happy path, while Codex did not edit Gemini React/hooks.
2. Investigate Chrome Windows notification observation; obtain successful real Chrome Windows subscription/provider notification evidence. Instrumentation confirms push handler execution and resolved showNotification, but neither headless nor headed Chrome exposes a notification. Retain failed smoke evidence. Passing Edge CDP injection cannot substitute for this.
3. Run real Android Chrome and real iPhone/iPad iOS 16.4+ installed Home Screen PWA QA. Record permission default/denied/revoked, visible/hidden/closed app tabs, refresh/reopen, offline recovery, reinstall, multi-device/logout, key rotation, Focus/DND/badge and native click after login. OS settings can suppress banners/sounds; record actual observations without guarantees.
4. Exercise live provider delivery on staging with non-production fixtures and a controlled owner account. Verify cash waiting copy, paid payOS/dine-in alerts, no cash-confirmation duplicate, expiry/retry and stale endpoint cleanup. Provider 2xx is accepted, never read/seen.
5. Review deployed schema drift and managed Auth session fields/retention before approved migration. Publish the reviewed P01 build through the separately approved deployment process, then verify origin/cookie scope and HTTPS `phoviet.work` SW/cache/revision through the real proxy/CDN; verify foreground voice/Realtime manually. Do not weaken CSP to make tests pass. The current public audit showed the expected assets are not yet there.

## Staged operator procedure (not executed)

1. Back up schema/config; keep `WEB_PUSH_ENABLED=false` and companion stopped. Inspect the migration against the target B02 schema and active business functions. Use normal reviewed migration tooling; never reset a shared database. Apply `20261030000300_web_push_p01.sql` only after separate environment authorization.
2. Generate independent VAPID and AES keys outside logs; store private VAPID/encryption keyring/dispatch secret in the secret manager. Fill documented runtime variables, fixed HTTPS APP_ORIGIN/APP_BASE_URL and the public Supabase configuration. Retain encryption keys needed to decrypt old device associations. Do not reuse payment/PIN/session key material.
3. Build the reviewed Docker image and verify public/sw.js, manifest/icons and worker in standalone output. With the flag disabled, deploy only under the normal approved staging change. Inspect `/sw.js` 200 JavaScript/no-store/Service-Worker-Allowed=/, root registration scope, manifest no-cache, standalone display/id/start_url and icon URLs. Check existing SW upgrades do not introduce another scope owner.
4. Enable on staging and start the companion through the reviewed overlay: `docker compose --env-file .env.production -f compose.production.yaml -f compose.push.yaml up -d app push-worker`. This example restarts the app and is not an instruction to run now. The worker has no host port and calls app:3000 over the private network. Keep all other containers/vhosts unchanged.
5. Verify protected internal dispatch/health reject unauthenticated requests. Monitor pending/dead/revoked/providerAccepted, oldestPendingSeconds and expiredLeases via Bearer-authenticated `/api/internal/push/health`; never place the secret in URL/shell history/log output. Verify outbound TLS/DNS connectivity to allowed FCM/Mozilla/Apple/WNS services. Do not print subscription endpoints/keys.
6. Connect container health and fixed worker events to existing operator monitoring. Worker 503 after a failed/stale cycle or >300-second delivery backlog, `push.dispatch_cycle_failed`, `push.backlog_alert` and `push.dead_letters_detected` require review. A log event/container health alone does not page an operator; external alert wiring must be validated on staging. Materialization source backlog can precede delivery records: also monitor outbox/worker cadence if volume grows. Current bounded capacity is five claimed deliveries per five-second cycle plus retry/expiry handling; no load guarantee is claimed.
7. Run device/provider/business matrix above, retain scrubbed evidence and obtain release approval through the normal workflow. Enable production only after all release blockers are resolved and the user separately authorizes that environment change.

## Rollback and recovery

Set WEB_PUSH_ENABLED=false, restart the app through its approved configuration procedure and stop only push-worker. Keep schema, delivery evidence, old encryption keys and existing business/Realtime worker intact. SW has no fetch handler/caches to unwind. Optional SW unregistration belongs to the UI/device rollout and must avoid disrupting unrelated registrations. Disable does not retract notifications already accepted by a provider.

Do not drop tables, delete outbox/order/payment rows or reverse B02/H01 migrations. Transaction failure during migration rolls back additive objects; after rollout prefer a forward fix. Re-enabling preserves dedupe/leases, skips expired one-hour alerts and does not replay pre-install historical outbox events. An outage or push failure does not change dashboard order truth; the owner can reload the authorized dashboard and continue normal operations.

## Remaining operating limits

No background custom voice/MP3; OS owns notification sound/banner. No guaranteed foreground visibility or guaranteed delivery. No customer/guest push. Encrypted subscription recovery requires retained keyring/backups. Unsupported provider hosts are rejected until explicitly reviewed. Browser unsubscribe and accurate client statuses pass the isolated owner-browser happy path but broader lifecycle coverage still requires Gemini/device QA. Real transport and owner UI are tested only through isolated local Edge fixtures, not staging or production. Android/iOS, production P01 assets, Chrome provider, native clicks and external monitoring remain unverified/incomplete.
