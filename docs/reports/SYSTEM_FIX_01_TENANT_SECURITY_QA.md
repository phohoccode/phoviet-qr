# SYSTEM FIX 01 — Tenant Security QA

## Environment status

The dedicated local Supabase profile was started and positively verified at loopback ports for safe fixture tests, then stopped. `.env.local` still points to a separate remote project whose environment class is not verified. Focused local checks ran: `npm run test:db` **9/9 PASS**, Realtime publisher **6/6 PASS**, and payment HTTP smoke **PASS** with synthetic fixtures. The full integration suite still failed **22/181** because the local DB has 27 migration history versions while the workspace has 21 migration files, including seven DB-only versions and later Ops Mode functions. Full runtime acceptance is therefore partial and schema-drift blocked.

## Fixture plan for a verified local/staging target

Create synthetic data only: stores A/B; owners A/B with disjoint memberships; table QR/session A/B; two guest browser contexts; one closed paid session with a still-valid receipt grant; one revoked/expired grant; one pending and one paid takeaway; Storage objects under both store prefixes. Keep all IDs random and record only redacted IDs/safe status codes.

## Negative matrix

| ID | Scenario | Expected result | Current status | Evidence/command to run later |
|---|---|---|---|---|
| T01 | Owner A reads/updates store B menu/categories/items | 403/404, no B data | BLOCKED | `tests/integration/menu/menu.test.ts`, owner HTTP smoke with two Auth users |
| T02 | Owner A reads B tables, QR, orders, settlement, settings and payment exceptions | 403/404, no cross-store projection | BLOCKED | `tests/integration/owner-hotfix.test.ts`, payments/owner HTTP smoke; catalog ACL check |
| T03 | Forged `storeId`, `ownerId`, header or cursor on owner route/RPC | 403/400, no mutation | BLOCKED | owner RPC negative cases and `requireApiOwner` route tests |
| T04 | Owner B joins A private Broadcast topic | join denied or no events | BLOCKED | `tests/integration/realtime/private-broadcast.mjs`; inspect `realtime.messages` policies |
| T05 | Guest A fetches guest B order/payment/pickup | 401/404; no body/credential | BLOCKED | `tests/integration/payments/http-smoke.mjs`, `tests/integration/orders/http-smoke.mjs` with separate cookies |
| T06 | Guest A fetches B bill/receipt/voice feed by guessed UUID/QR | 403/404; no snapshot/event | BLOCKED | billing/receipt HTTP tests; `getGuestVoiceEvents` scope matrix |
| T07 | Closed session receipt: prior guest within TTL | paid receipt only, correct session | BLOCKED | `tests/integration/billing/receipt-migration.test.ts`; target TTL read from policy |
| T08 | New guest or revoked/expired prior grant reads closed receipt | 403/404/410, no stale cache | BLOCKED | receipt migration and browser cookie/session transition tests |
| T09 | PIN-required, quick QR, GPS/fallback, wrong/expired PIN and poor GPS | server capability/PIN rules decide; GPS alone never authorizes | BLOCKED | `tests/integration/table-pin.test.ts`, `qr-sessions.test.ts`, HTTP negative matrix |
| T10 | Takeaway unpaid enters FIFO or pickup | rejected; no ticket/completion | BLOCKED | `tests/integration/payments/payments.test.ts`, `orders/orders.test.ts` |
| T11 | Duplicate/late/mismatch signed webhook | evidence retained; no false paid/ticket | BLOCKED | payment integration + HTTP smoke; signed TEST ONLY fixtures |
| T12 | Two simultaneous pickup completions | one completion, second idempotent/conflict | BLOCKED | payments integration concurrent completion case |
| T13 | Owner upload/delete into another store's Storage path | rejected; no object leakage | BLOCKED | `tests/integration/owner-storage.test.ts`; Storage policy catalog |
| T14 | Anonymous/authenticated direct table/RPC access | denied by ACL/RLS | BLOCKED | read-only `system_fix_01_ops_readonly.sql` plus catalog grant query |
| T15 | Browser bundle/log scan for service-role/private keys | zero matches | NOT_RUN in this fix | build then scan generated client chunks on a safe build; no remote calls |

## Focused local evidence

- `npm run test:db`: 9/9 PASS, covering real local Auth/SSR cookie transport, owner membership isolation, anonymous direct-read denial, intended owner-column restrictions and cross-store checks.
- `npx vitest run --config tests/integration/vitest.config.mts tests/integration/realtime/publisher.test.ts`: 6/6 PASS on a disposable local database; this verifies publisher migration/retry/idempotency behavior, not a running pg_cron installation.
- `node tests/integration/payments/http-smoke.mjs`: PASS on loopback synthetic fixtures; 20 signed webhook deliveries yielded one ledger/ticket/credential, 20 completion replays yielded one audit/outbox, and Cron GET auth was checked.
- Full integration: 18 files passed and 7 failed, 22/181 tests failed across orders, billing, owner queue, storage, phase2 and Realtime HTTP. The failures are retained as evidence of current local schema/function drift; no reset or migration was used to hide them.

The local catalog also reported `owner_enabled=false`, no `pg_cron` extension, zero orders/outbox/payment-inbox rows after fixture cleanup, and DB-only migration versions `20261025000200`–`20261025000700`. These facts prevent a claim that all tenant/security paths are current and green.

## Current source controls reviewed

- Owner identity is remotely verified with `auth.getUser()` and `owner_members` membership (`src/server/auth/verify-owner.ts:15-38`); owner APIs call `requireApiOwner`.
- Public order/payment/receipt/voice paths require guest cookie/browser/grant proof (`src/server/security/request-context.ts:7-28`, public routes).
- Server-side variant pricing is selected by `(store_id, menu_item_id, is_active)` and written to order snapshots (`supabase/migrations/20261025000100_menu_variants.sql:273-292,353-372`).
- PayOS signed webhook, amount/account/currency, inbox idempotency and paid-before-ticket guards remain DB/provider authority (`src/server/payments/payos.ts:106-150`; `supabase/migrations/20261024001000_takeaway_payments.sql:114-131,246-257`).
- Private Realtime policy scopes authenticated topics to `owner:<store_id>` (`supabase/migrations/20261024002000_private_realtime_outbox.sql:116-141`); guest delivery remains authorized HTTP feed/polling.
- Storage upload path is formed from authenticated owner store ID and validated image bytes (`src/server/menu/storage.ts:16-58`). Deployed bucket policy remains unverified.

## Catalog checks and drift

`supabase/diagnostics/system_fix_01_ops_readonly.sql` checks:

- target database/address/role/version and installed `pg_cron`/`pgcrypto`;
- exact named scheduler rows and recent run details;
- `realtime_delivery_config.owner_enabled`;
- security-definer/search-path configuration and execution privilege for publisher/payment functions;
- RLS enabled/forced state on outbox, payment, order and receipt tables;
- outbox oldest/pending/failed/published/skipped/archive counts;
- payment inbox retry age/errors and pending intent age/recent success/exception counts.

The file is SELECT-only and contains no migration, seed, flag update, cron installation or event firing. Its exact statements were not run as one file because the local target has no `cron` schema; equivalent safe catalog queries were run manually for local DB identity, migration versions, RLS/policies, Realtime flag, relation counts, functions and indexes. The remote target remains **NOT RUN**.

## Result

No tenant authorization failure was reproduced in the focused local DB/Auth and payment HTTP checks. The complete matrix is not green because the current local DB schema/function history drifts from the workspace and 22 integration tests failed. This is a runtime acceptance blocker, not a claim that hosted tenant isolation is proven. If any T01–T14 case fails on a reconciled target, capture only redacted status/result evidence, patch the smallest backend/SQL surface, add a regression test and rerun the full matrix. Never weaken RLS/ACL or add client-only gates.
