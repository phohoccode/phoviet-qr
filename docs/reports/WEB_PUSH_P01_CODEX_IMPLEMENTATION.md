# Web Push P01 — Codex implementation

2026-10-30. Backend/infrastructure implemented locally; production release remains blocked by [release gate](WEB_PUSH_P01_RELEASE_GATE.md). Contract [P01-v1](../handoffs/WEB_PUSH_P01_API_CONTRACT.md) is locked. No commit, push, merge, deployment or hosted migration was performed. React/UI/hooks remain Gemini-owned and were not edited by Codex.

## Files and responsibilities

| Paths | Result |
|---|---|
| `src/app/api/owner/push/**` | Authenticated config, current-device status, subscribe/remove, per-device preferences and test routes. Existing API envelope, exact mutation Origin, strict JSON/body bounds and no-store responses. |
| `src/app/api/internal/push/{dispatch,health}/route.ts` | Constant-time Bearer authentication; bounded dispatcher and aggregate health only. No URL credentials or recipient overrides. |
| `src/server/push/{identity,http,service,database,errors}.ts` | Verified owner/store/session, opaque HttpOnly device cookie, scoped RPC operations, safe typed errors. Client cannot set identity, paid state or notification content. |
| `src/server/push/{config,crypto,subscription,transport,payload,dispatcher}.ts` | Separate AES-256-GCM keyring with owner/store/device/endpoint AAD; key validation; provider allowlist; public DNS validation/pinning; standard VAPID/aes128gcm via `web-push`; no redirect; fixed payload and durable dispatch. |
| `src/lib/validations/push.ts`, `src/types/contracts/push.ts` | Strict schemas and shared P01 event/device contract types. |
| `supabase/migrations/20261030000300_web_push_p01.sql` | Five additive transport tables, RLS, scoped server-only RPCs, unique fanout records, distributed leases, retry/retention/revocation. No business writer or trigger replaced. |
| `public/sw.js` | One root SW, fixed safe notification copy, stable tag and dashboard click target. No fetch/cache handler, secret, MP3 or TTS. |
| `public/site.webmanifest`, `src/config/security-headers.ts` | Explicit id/start_url/scope, SW JavaScript MIME/no-store/root scope header, manifest no-cache. Existing icons and branding retained. Manifest normalized to LF. |
| `scripts/push-dispatch-worker.mjs`, `compose.push.yaml`, `Dockerfile` | Opt-in companion worker, no public port, protected internal calls, DB-owned durable jobs, local health endpoint. Fixed log events for failures, backlog >300 seconds and new dead letters. Backlog makes container health fail. Docker copies current worker/static assets. |
| `.env.example`, `package.json`, `package-lock.json` | Server-only runtime configuration and pinned `web-push@3.6.7`/types. No real key added. |
| `tests/{unit,auth,integration}/web-push*.test.ts`, `tests/integration/push/*.mjs`, `scripts/p01-run.mjs` | Validation/auth/transport/SW, real disposable DB, migration rollback, browser injection, worker and Docker smoke with timestamped scrubbed evidence. |

## Event and delivery behavior

The existing committed `outbox_events` is the source. Push reads it independently and never writes Realtime publication markers. A transaction materializes channel-specific consumption/event/delivery records. Stable event IDs and `unique(event_id,subscription_id,channel)` dedupe retries and webhook replay. The network call happens after the claim transaction commits.

| Canonical event | Push |
|---|---|
| Guest dine-in `order.accepted` | One `dine_in_order` per new order/round. Ignore duplicate `order.created`. |
| Guest takeaway accepted after verified bank payment | One `takeaway_paid`; initial unpaid order and payment.updated are excluded. |
| B02 version-matched `payment.cash_requested` audit plus `payment.instructions` | `cash_requested`: waiting for collection only, no paid/FIFO claim. |
| Owner cash confirmation or H01 assisted cash accepted | No new-order push by default. Existing Realtime/voice remain authoritative for foreground updates. |
| Confirmed exception/review | Generic `payment_review` without financial/customer details. |
| `order.ready` | `kitchen_ready` only when the device kitchenUpdates preference is enabled; default off. |

Claims use SKIP LOCKED only for transport deliveries, never the kitchen FIFO. Each batch claims at most five jobs for 120 seconds. Immediately before sending, the dispatcher rechecks session, owner membership, preferences, key version, subscription revision, event expiry and current business relevance. Stale cash requests after settlement are suppressed. This narrows races; an already accepted provider notification cannot be recalled.

Attempts stop at six or one-hour event expiry. Retry uses exponential backoff/jitter (15–3600 seconds) and bounded Retry-After. 404/410 removes the affected transport capability; 401/403 requires resubscription/key review. Crash recovery is at-least-once: a provider may receive a repeated attempt after an ambiguous crash. Stable topic/tag/eventId and renotify=false reduce visible duplicates; they do not guarantee exactly-once human delivery. `sent`/lastSuccessAt means provider acceptance only.

The final policy tests also cover a `payment_review` after a previously admitted bank payment: it creates a generic review delivery only for devices with `paymentAlerts=true`, while the original paid alert is not duplicated and the order ticket is unchanged. `kitchen_ready` is similarly gated by `kitchenUpdates`, which defaults false per device.

The final no-loss regression reads the actual owner orders service before and after a transport rejection and after acceptance retry. Cash-waiting work stays in exceptions and verified-bank work stays in the queue, with unchanged detail/counts. All 18 P01 DB tests pass in [db-no-loss-reload](evidence/WEB_PUSH_P01_db-no-loss-reload_2026-10-30T08-02-35-470Z.json); provider transport is mocked in that suite, while the separate owner-browser fixture covers actual Edge delivery.

## Security and lifecycle

No endpoint/key is returned in device state or logged. Supported HTTPS provider hosts are fixed in the contract; all resolved addresses must be public and the HTTPS connection pins a validated address. Redirects are not followed. Payload is limited to 2048 bytes and fixed dashboard copy, with no names/phone numbers/order/payment credentials.

Each device association binds a verified Auth session. Logout/session expiry, membership removal, ban/deletion block subsequent sends. Other sessions/devices remain independent. Associations expire after 30 days without verification. Explicit removal clears only the cookie device and its pending deliveries. Auth account deletion cascades only its push subscriptions/deliveries, so transport foreign keys cannot block deletion. Push events contain no subscription capability. UI must also unsubscribe the browser where possible.

Metadata retention is 30 days after event expiry; consumed IDs remain while their hot source outbox row exists, preventing historical replay. No order/payment/financial outbox data is pruned by P01. Ten active devices per owner, 100 per store; DB registration/test limits prevent uncontrolled fanout.

## Migration and operator handoff

Migration requires existing B02 tables and managed Auth sessions. It uses a transaction and a 3-second lock timeout, no backfill of historical alerts. Local clean-chain/upgrade and transaction rollback passed; hosted schema drift and hosted Auth behavior remain unverified. The initial local cleanup alias defect was corrected; final source and disposable DB use the corrected function. Account-deletion cascades were added before any cloud application.

Runtime variables: `WEB_PUSH_ENABLED=false` by default; `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_KEY_ID`, `VAPID_SUBJECT`; independent `WEB_PUSH_ENCRYPTION_KEYS`, `WEB_PUSH_ACTIVE_ENCRYPTION_KEY_ID`; `WEB_PUSH_DISPATCH_SECRET` (at least 32 random characters). The public VAPID key comes from authenticated config, so no NEXT_PUBLIC secret/build variable is needed. Store private values in the deployment secret store only.

Encryption rotation: add the new key to the ring, switch active ID, retain old decrypt keys until old associations are refreshed/expired. VAPID rotation: change the pair and key ID together; old devices become resubscribe_required, and Gemini must compare applicationServerKey before user-action resubscription. Do not relabel an old browser subscription with a new key ID.

Staged rollout and rollback are specified in the [release gate](WEB_PUSH_P01_RELEASE_GATE.md). Disable the flag and stop only the companion worker for rollback; retain additive schema/evidence and old encryption keys. No destructive down migration is needed. Existing business and Realtime processing continues independently.

## Known integration work

Local config/send audit (2026-10-30): a bare email in `VAPID_SUBJECT` caused the server to report disabled despite a valid key pair. The local value was corrected to `mailto:` and the tracked example restored to empty key placeholders. Config now returns fixed nullable diagnostic fields through the existing HTTP adapter feedback path; React/hooks were not changed. [Config runtime evidence](evidence/WEB_PUSH_P01_config-runtime_2026-10-30T08-20-49-694Z.json) verifies the running local dev server returns enabled/public key only after real owner Auth. Regression: 55 unit, 5 route auth and 10 focused UI tests pass, with lint/typecheck passing. See the additive contract clarification.

The local test notifications also exposed an operational gap: no dispatcher was running, leaving two jobs pending. `npm run push:worker:dev` now loads Next's development env files and starts the existing durable worker in a second terminal; Docker keeps its direct runtime entry. Starting this worker processed both pending jobs with provider HTTP 201 and healthy local worker status. The later [runtime observation](evidence/WEB_PUSH_P01_local-worker-runtime_2026-10-30T08-24-35-671Z.json) recorded five accepted deliveries and no pending jobs as the user continued testing. Provider acceptance does not prove an OS banner/sound or human observation. The dev worker must remain running while testing.

See [Codex UI review](../handoffs/WEB_PUSH_P01_CODEX_UI_REVIEW.md). Gemini fixed the previous lint/copy failure, active-state checking, explicit-enable key rotation, secure-context detection and retry ID. Remaining re-POST/disable-remount/verification-cadence and permission-timing requirements are documented there. Full lint/typecheck/build now pass; focused Web Push/cash UI is 21/21, but the complete UI suite is 483/488 with unrelated admission/revenue assertions failing. The final owner-browser E2E now exercises the real Gemini enable/reload/disable UI against authenticated local API/Auth, encrypted storage, protected dispatch and an ephemeral Edge provider; all five recorded cases pass. Chrome notification observation/provider registration remains unverified. Edge injected SW smoke and the opt-in provider fixture also pass with origin tabs closed; neither OS banner/sound nor authenticated native notification click was verified.

Shared-tree review also observed concurrent README/DEVELOPMENT and temporary brand-source deletions outside P01; Codex did not change or restore them. Historical payment stress evidence regenerated by the regression was restored to its pre-run baseline. Infrastructure lint, typecheck, Docker/compose, relative report links and JSON integrity passed; scoped secret scan found no matches, with heuristic limits recorded in QA evidence. A read-only request to current `https://phoviet.work` confirmed missing P01 assets (`/sw.js` 404, manifest lacks P01 scope/start_url/id); no remote change was made. Gemini corrected its VAPID env aliases to match the contract and `.env.example`.
