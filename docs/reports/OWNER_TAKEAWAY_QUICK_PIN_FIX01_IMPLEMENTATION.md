# OWNER TAKEAWAY QUICK PIN FIX01 — implementation

## Behavior

An authenticated owner enters either the customer's existing pickup code or the configured quick PIN into the existing six-digit form for the selected takeaway order. Success uses the same pickup transaction/result/event. The HTTP request and response contracts, form markup, copy, buttons and layout are unchanged.

Configuration (blank placeholder only):

```dotenv
OWNER_TAKEAWAY_QUICK_PIN_ENABLED=false
OWNER_TAKEAWAY_QUICK_PIN=
```

Only literal `true` opts in. The PIN must be a string of exactly six ASCII digits; no trimming or number conversion. Leading zeros are retained. Missing/disabled/invalid configuration disables only quick verification; customer verification remains live. Invalid opt-in emits one allowlisted `pickup.quick_pin_config_invalid` warning per process without values, validation details, body or exception data. Validation runs at Node startup and when the owner completion path uses the configuration.

Keep the value in the deployment's server secret/environment configuration. Never use `NEXT_PUBLIC_`, commit it, add it to client configuration, record it in telemetry or copy it to SQL. Restart/redeploy **all Node replicas** after changing ENV when the platform does not hot-reload it. No real secret file was edited.

## Files and boundary

- `src/lib/env/server.ts`: optional fail-closed server secret validation, independent of the required Supabase secret schema.
- `src/server/pickup/quick-pin.ts`: server-only HMAC-SHA256 digests compared with `timingSafeEqual`; both buffers are 32 bytes. No default PIN or generated runtime owner PIN.
- `src/server/pickup/service.ts`: one call from `completeTakeawayPickup` after the route has verified owner/store; sends only a computed boolean plus the existing contextual HMAC proof/fingerprint. The configured secret never crosses the DB boundary.
- `src/instrumentation.ts`, `src/server/security/trace.ts`: startup validation and allowlisted warning.
- `src/components/owner/orders/use-pickup-verification.ts`: three lines of invisible retry wiring. A definitive 4xx rejection ends an intent so the same form can correct its code. Network/5xx uncertainty retains the original request ID. No form/copy/layout or other UI source changed.
- `.env.example`: empty placeholder, default-off, server-only and restart guidance.
- `supabase/migrations/20261028000200_owner_takeaway_quick_pin_fix01.sql`: forward-only guarded executor patch.
- Tests: unit ENV/secret/wire validation, real disposable migration validation, real payment/pickup integration additions, real Auth/API/Chromium acceptance and redacted evidence.

## State machine and persistence

Before: customer HMAC comparison -> ordinary pickup completion.

After: customer HMAC comparison **or server-verified owner quick PIN** -> the same ordinary pickup completion. The additional flag is not accepted by the HTTP schema, and anonymous/authenticated DB roles cannot call the RPC.

Both methods still require the selected order's authenticated store, TAKEAWAY, authoritative succeeded payment and matching ledger, no reconciliation hold, READY, current version, existing matching-key credential, unexpired/unconsumed credential and existing throttle/lock checks. The quick PIN cannot advance preparation, repair payment, handle DINE_IN or auto-select an order. All payment/FIFO/ledger and customer/table/login/recovery routes remain unchanged.

The executor retains the original store -> intent -> order -> credential locks and same-key advisory lock. Successful completion still writes `order.completed`, consumes the same credential and stores one command result, atomically. A numeric collision between customer and owner PIN completes once. Same command retries retain the old result even after disabling/rotating ENV; a fresh request cannot complete an already completed order. Raw code/PIN, the boolean and proof do not enter persisted replay/audit/outbox; the existing keyed request fingerprint remains contextual and nonreversible without the server key.

## Why a migration

The old SQL requires the customer proof inside the transaction. Completing outside it, fabricating the customer's proof, or creating another completion transaction would weaken authorization/locks/audit. The additive definition patch changes only the final comparison and adds a default-false local flag. It verifies the exact audited executor fingerprint, retains invoker security, search_path, timeout and service-role-only ACL, and rewrites no rows. Applied migrations were not edited.

It was first tested in a newly created/dropped disposable database. Then only the pending FIX01 migration was applied with `supabase migration up --local` to the verified loopback Supabase project. No linked or production target was contacted or migrated.
