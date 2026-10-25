# REALTIME I01 — delivery contract

Implemented contract. Public API for presentation is
`useAuthorizedSnapshot<T>` from `src/features/realtime/use-authorized-snapshot.ts`.
Input: `scope`, `audience`, `enabled`, `fetchSnapshot(signal)`, `onSnapshot`,
`onError`, `pollMs`, `safetyMs`, `onConnectionModeChange`, `onMetric`.
Optional `maxFailures`, `stopStatuses`, `shouldPoll`, and `onResume` retain the
bounded tracking/pickup lifecycle. Manual `retry()` explicitly rechecks GET
authorization after denial; it cannot retry a business mutation.
Output: `state: ConnectionViewState`, `retry(): Promise<void>` (GET only),
`lastSyncedAt`, `isStale`, `blockedReason`.
Types live in `src/features/realtime/types.ts`, structurally compatible with
Gemini's `src/components/realtime/types.ts`. Tokens never go into UI props.

Publisher: migration 020, main-database `supabase/operations/realtime_scheduler.sql`.
`pg_cron` runs a bounded `FOR UPDATE SKIP LOCKED` batch every second, reading
committed outbox rows. No business transaction calls the publisher. Flags start
OFF. Native DB Broadcast inserts into `realtime.messages`; WAL delivery occurs
after the publication transaction commits. Direct insert mirrors `realtime.send`
without its swallowed errors, so publication failure cannot mark success.
The publisher must be tested against the managed schema on SDK/service upgrades.

Envelope has exactly six fields: `eventId` (outbox id), `type`, `aggregateId`,
`aggregateType`, `version`, `occurredAt`. Raw outbox payload is never copied.
Topic: `owner:<store UUID>`, private, event `invalidation`. Store derives from DB
relations; no client-selected routing. `published_at` means DB publisher accepted
the row, never browser acknowledgement. Browser delivery is best effort.

| Existing topics | Aggregate / version |
| --- | --- |
| order.created/accepted/preparing/ready/completed/payment_updated | order / order version |
| payment.exception/review_required/expired/instructions, pickup.issued | order / order version |
| payment.updated | payment_intent / borrowed order version |
| table_session.opened/updated/closed/receipt_ready | table_session / session version; topics may share it |
| menu.updated | menu (store id) / store version |
| store.updated, qr.updated | store / store version |

`payment.succeeded` exists in order audit only; no invented outbox topic.
Two audit/outbox IDs need not match. Time is diagnostic, never a global cursor.
Unknown/unroutable and pre-installation rows are retained with a skip reason.

Owner authorization: same-origin POST `/api/owner/realtime/authorization`, remote
Auth getUser + RLS membership check, then extract native access JWT. It is held
in memory only (no refresh token/service role). This intentionally exposes the
owner's existing access JWT to same-origin JS while realtime is enabled; it
changes the previous HttpOnly-only token boundary and needs deployment review.
RLS checks exact topic + auth.uid membership, SELECT broadcast only. Restrictive
policy prevents a permissive SELECT policy from widening this scope. Managed
table grants may originate from `supabase_realtime_admin` and survive postgres
REVOKE; restrictive false INSERT/UPDATE/DELETE policies enforce denial anyway.
Managed join probes do not fill the `private` column: RLS checks exact topic,
extension and membership, while both publisher and subscription set private.
Server flag `OWNER_REALTIME_ENABLED=false` avoids token exposure.
Every reconnect and at most 60 seconds revalidates Auth/membership and rejoins.
Snapshots also check membership. RLS at join does not instantly revoke an open
socket: metadata can remain visible until revalidation/token expiry; GET never
authorizes by hint. Logout/unmount/offline removes channel and in-memory token.

Guest: **GUEST_RT_BLOCKED**, deliberately no token-minting endpoint/channel.
Current HttpOnly capability is not a Supabase JWT. Guest data stays behind
authorized existing GETs. Future guest realtime requires compatible short-lived
scope JWTs, rotating/revocable namespaces, and real negative socket tests.
QR/ticket/order UUID cannot authorize a subscription. S1 receipt capability is
independent from S2 ordering, and is never exchanged for a public channel.

Client: immediate GET polling during handshake, SUBSCRIBED triggers a full
baseline GET, hints coalesce 200ms, one request per scope, trailing refresh if a
hint arrives during GET. Dedupe: event id + aggregate/topic/version; created and
accepted coalesce, distinct shared-version topics remain valid. Cache max 512
keys, TTL 120s, reset per scope/principal. No localStorage authorization.
Live safety GET defaults 30s; fallback 6s; errors exponential to 60s and honor
Retry-After. Background slows to 30s, focus/online debounced refresh. 401/403/410
stops timers/channel. Abort/sequence checks discard unmounted responses.
API-specific adapters must reject older versions and preserve paid receipts.

No voice engine exists. No hints or snapshot diffs produce toast/voice. A future
voice facade may accept only a live authorized domain hint followed by current
eligible snapshot, plus its own semantic dedupe and cross-tab leader. Menu/QR,
initial/reconnect/focus/poll/history are never announcement sources.

State mapping: connecting/reconnecting still poll, live only after SUBSCRIBED
and a successful snapshot started after that join,
fallback = healthy authorized polling, offline = suspended, unauthorized =
reauthentication required, error = stale snapshot with bounded GET retry.
`lastSyncedAt` records successful client GET time, not row updatedAt.
Per the user's explicit product decision on 2026-10-24, all connection-state
presentation is hidden. Typed state, authorization errors, manual refresh, and
automatic recovery remain available; no connection banner/pill is rendered.

Operations: publisher retries failures 1–300s; metrics RPC
`realtime_delivery_health()` exposes counts/age/attempts without payloads.
Hot published/skipped rows older than 30 days archive in batches, preserving
the whole original evidence in a private cold table. Pending rows never expire.
Cold archive retention is operator-managed; no automatic evidence deletion.
Monitor cron.job_run_details and archive size; size storage by measured rate.
Rollback: server flag false + DB owner_enabled=false, retain schedules/data or
unschedule named jobs. All data screens must continue authorized polling.

Deployment order: migration 020, then the main-database scheduler script
(`pg_cron >=1.5`, never a long-lived Vercel request), then private owner smoke
tests. Keep both flags OFF until those tests pass. In Supabase Realtime project
settings require private-only channels (disable public access); audit any existing
`realtime.messages` policies and test cross-store joins. Managed Realtime's
`supabase_realtime` publication must include `realtime.messages`; application
business tables do not need public Postgres Changes subscriptions. Confirm plan
connection/message limits in the deployed project; local results cannot prove
hosted capacity. Enable the DB flag as postgres, and set the server environment:

```sql
update public.realtime_delivery_config set owner_enabled=true where singleton;
select public.realtime_delivery_health();
select jobname, schedule, active from cron.job where jobname like 'qr-realtime-%';
select j.jobname,r.status,r.start_time,r.end_time
from cron.job_run_details r join cron.job j using(jobid)
where j.jobname like 'qr-realtime-%' order by r.runid desc limit 20;
```

Set `OWNER_REALTIME_ENABLED=true` only on the intended Next deployment. The two
flags default OFF. Local `supabase:start` now starts Realtime; restarting a stack
must preserve its existing database. This implementation was exercised locally,
not applied to a hosted project. There is no guest enable flag because no safe
guest transport/JWT implementation is installed.

Health RPC reports pending/failed/age/attempts/published/skipped/archive counts.
The hook exposes `onMetric` (`snapshot_ok` with request duration,
`snapshot_failed`, `fallback_activated`, `hint_coalesced`, `subscribed`),
`onConnectionModeChange` and `lastSyncedAt` for safe instrumentation. No raw
payload/token is accepted by these diagnostic callbacks. Existing server API
traces record status/duration/correlation ID; no centralized browser telemetry
backend is installed. Cron execution logs retain seven days in bounded hourly
batches; named scheduling preserves job IDs across reruns so cleanup still finds
their history. Cold archive storage still needs an operator retention policy.
