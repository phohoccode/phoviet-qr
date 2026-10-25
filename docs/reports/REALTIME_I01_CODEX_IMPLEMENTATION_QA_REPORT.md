# REALTIME_I01 — Codex implementation and QA report

Date: 2026-10-24  
Scope: durable outbox publication, private owner Broadcast, authorized snapshots, and polling fallback.

The implementation is additive. Business transactions still decide order acceptance, payment, FIFO, pickup, and settlement. Realtime only publishes an invalidation hint after a committed outbox row; every consumer reads the current authorized snapshot.

## Delivered

| Area | Source | Result |
| --- | --- | --- |
| Durable publisher and retention | `supabase/migrations/20261024002000_private_realtime_outbox.sql` | Batch `FOR UPDATE SKIP LOCKED`, safe projection, retry/backoff, archive, health RPC; default disabled |
| Scheduler | `supabase/operations/realtime_scheduler.sql` | pg_cron publisher every second, archive every minute, bounded run-log cleanup |
| Owner authorization | `src/app/api/owner/realtime/authorization/route.ts`, `src/server/realtime/policy.ts` | Same-origin verified owner, exact store topic, native access JWT in memory only |
| Client delivery | `src/features/realtime/` | GET baseline, 200 ms coalescing, dedupe, stale/version guards, offline/error/auth fallback |
| Data adapters | owner queue/tables, order tracking, payment, bill/receipt | Authorized GET only; guest Broadcast remains blocked (`GUEST_RT_BLOCKED`) |
| Presentation | `src/components/realtime/` | Hidden by product choice; no connection banner/pill is rendered |

The publisher sends exactly six fields: `eventId`, `type`, `aggregateId`, `aggregateType`, `version`, and `occurredAt`. It never copies an outbox payload into Broadcast. Pickup codes, payment references, QR secrets, and customer data are excluded.

## Verification evidence

Commands run in the local Supabase PostgreSQL 17/Auth/Realtime stack:

- `npx vitest run --config tests/unit/vitest.config.mts`: **161/161 PASS** (23 files).
- `npx vitest run --config tests/auth/vitest.config.mts`: **53/53 PASS**.
- `npx vitest run --config tests/integration/vitest.config.mts`: **178/178 PASS** (25 files, including the publisher and real HTTP snapshot cases).
- `node tests/integration/realtime/private-broadcast.mjs`: **12/12 PASS**; real private channel isolation, rerunnable scheduler IDs, rollback, retry, open-socket JWT expiry, 100-event burst, pg_cron publication, and membership revocation checks are recorded in [REALTIME_I01_LOCAL_PRIVATE_BROADCAST.json](evidence/REALTIME_I01_LOCAL_PRIVATE_BROADCAST.json).
- The HTTP evidence records real Next production + local Auth/PostgreSQL/Realtime: private hint to authorized GET, killed WebSocket with automatic polling, rejoin baseline, two Takeaway browser scopes, and disabled-mode polling. See [REALTIME_I01_LOCAL_HTTP_SNAPSHOT.json](evidence/REALTIME_I01_LOCAL_HTTP_SNAPSHOT.json).
- `npm run test:db`: **9/9 PASS**. `npx vitest run --config tests/ui/vitest.config.mts`: **321/321 PASS**. `npm run typecheck`: PASS. `npm run lint`: PASS. `npm run build`: PASS (Next 16.4.2 production build; only the existing `metadataBase` warning).

Measured local runs are diagnostic only: private Broadcast 100-event p50/p95 hint latency was **304/305 ms** (batch 160 ms; observed 292.4 hints/second for this short run). The HTTP controller measured live event-to-authorized-snapshot p50/p95 **563/1217 ms** and fallback **2679/5483 ms** over sequential 20-event runs. Live mode performed seven snapshot GETs for the 20-event burst. The two modes used separate valid owner writers to respect the existing 30 writes/minute limit. No production policy was loosened.

Environment: Windows, Node 22.13.1, Next 16.4.2 production, local Supabase PostgreSQL 17/Auth/Realtime and real pg_cron. Benchmark has one snapshot subscriber plus a domain writer (two logical VUs), 0 failed events, and correlated burst samples. Event-to-snapshot starts at the database writer timestamp and ends when the production controller applies the authorized HTTP response; it excludes browser rendering. The private test's two store subscribers test isolation; its 100-event figures measure hints, not snapshots. These are not hosted capacity claims.

## Requirement matrix

| Requirement | Status | Evidence / limit |
| --- | --- | --- |
| Owner A/B isolation | PASS | Real private-broadcast test |
| Two Takeaway scopes from one QR | PASS | HTTP snapshot test |
| Closed S1 receipt vs new S2 isolation | PASS | Billing/session and receipt migration integration tests; adapter pins S1 after denial. Guest delivery uses authorized polling |
| Guest without PIN cannot subscribe | PASS | Guest realtime is deliberately blocked; owner channel RLS negative tests pass |
| Expired/revoked authorization cannot render sensitive data | PASS | Real open-socket JWT expiry, membership GET/rejoin denial, transport 60 s revalidation tests, and inflight GET discarded after denial. Membership metadata revocation is not instantaneous |
| Duplicate webhook / review hold correctness | PASS | Existing payment review and regression suites; realtime never mutates payment/order |
| Dine-in FIFO | PASS | Existing order/queue integration suites; realtime is GET-only |
| Burst coalescing / no outbox loss | PASS | Controller unit tests plus real 100-event publisher run |
| WS kill and recovery | PASS | Real HTTP snapshot test |
| Refresh/focus/StrictMode/2-tab cleanup | NOT_TESTED (browser) | Controller teardown/focus and shared transport refcount/refresh tests PASS; actual browser hydration, StrictMode remount and two-tab visual exercise have not been run |
| Settlement → paid receipt, stale guards | PASS | Existing billing/session suites and bill hook version guards |
| Pickup `ORDER_NOT_FOUND` regression | PASS | Existing pickup alias migration and tracking lifecycle suites |
| Offline / unauthorized / no voice | PASS | Controller tests; no snapshot notification callback |
| Disabled/unconfigured Realtime | PASS | Authorization returns disabled and authorized GET remains available |
| Full regression/build | PASS | 161 unit, 53 auth, 178 integration, 9 DB, 321 UI, typecheck, lint, and production build pass |

## Deployment and rollback

1. Apply migration 020 to the main Supabase database, then run `supabase/operations/realtime_scheduler.sql` with pg_cron >= 1.5.
2. Keep `realtime_delivery_config.owner_enabled=false` and `OWNER_REALTIME_ENABLED=false` until the private-channel smoke test passes. Enable both together.
3. Monitor `public.realtime_delivery_health()` and `cron.job_run_details`; do not log payloads or tokens.
4. Roll back by setting both flags false. Authorized polling continues. Schedules and outbox evidence may remain for diagnosis, or the three named jobs can be unscheduled.

The owner authorization endpoint intentionally exposes the already-issued native owner access JWT to same-origin JavaScript while the feature is enabled. It never exposes a refresh token or service key, and this tradeoff must be included in deployment review. Guest JWT minting was not added because the existing HttpOnly guest capability is not a Supabase JWT; guest screens stay on authorized polling.

## Boundaries and handoff

- Hosted deployment, hosted policy/settings/limits, responsive browser QA, and a physical two-tab session remain **NOT_TESTED**. No hosted migration or flag was applied. Local private Broadcast is real; guest Broadcast is **GUEST_RT_BLOCKED** by the explicitly permitted fallback architecture.
- User explicitly chose **hide all connection states** on 2026-10-24. Gemini's `return null` presentation is preserved. This overrides the original presentation-status requirement; authorization failures still clear protected content and show the existing access/error flow. Static UI tests prove markup only, not runtime connectivity.
- `useAuthorizedSnapshot<T>` exposes `state: ConnectionViewState`, `retry()` (GET only), `lastSyncedAt`, `isStale`, `blockedReason`, and callbacks `onConnectionModeChange`/`onMetric`; see the [delivery contract](../contracts/REALTIME_I01_EVENT_DELIVERY_CONTRACT.md). No token enters presentation props.
- No voice runtime exists. Snapshot diffs, initial load, focus, and reconnect emit no toast/voice. Existing explicit mutation feedback remains. New realtime code has no mutation interface.
- Outbox evidence older than 30 days is archived privately, not erased. Cold storage retention remains operator-managed. Cron run logs are bounded; scheduler reruns preserve job IDs and explicitly reactivate named jobs.
- Scope/version/abort guards cover tracking/payment switches, owner filters/auxiliary reads, stale paid bills, and S1 pinning. Payment denial removes old checkout instructions; inflight responses cannot apply after authorization denial.
- API logs contain status/duration/correlation only. Health RPC and typed client metric callbacks exist; centralized browser telemetry is not installed.

