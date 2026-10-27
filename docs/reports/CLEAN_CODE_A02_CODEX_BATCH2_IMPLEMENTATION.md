# CLEAN CODE A02 — Batch 2 implementation

## Slice 1: owner Realtime authorization

| Before | After |
|---|---|
| `POST /api/owner/realtime/authorization` checked origin/query, created the SSR client, verified owner, queried the feature policy, read the native session, validated principal/expiry, constructed the topic/token DTO and mapped errors. | The route keeps origin/query checks, request-scoped client creation and owner verification, then delegates to `getOwnerRealtimeAuthorization(client, owner)`. The service owns policy gating, session/principal/expiry validation and DTO construction. |

Changed files:

- `src/server/realtime/authorization.ts` — new server-only use-case boundary.
- `src/app/api/owner/realtime/authorization/route.ts` — transport adapter reduced to delegation and existing error mapping.

The wire union, topic format, access-token handling, feature flags, disabled response and 401/403 statuses are unchanged. Refresh tokens are still never returned.

## Slice 2: internal Bearer authentication

| Before | After |
|---|---|
| `verifyReconcileSecret` and `verifyReconcileCronSecret` each implemented the same hash/timing-safe comparison. The menu-image cleanup GET route repeated the CRON comparison inline. | `src/server/security/internal-auth.ts` owns the one comparison primitive. Payment wrappers delegate to it, and the cleanup route uses the existing CRON wrapper. |

Changed files:

- `src/server/security/internal-auth.ts` — new server-only helper with explicit allowed environment-variable names.
- `src/server/payments/service.ts` — wrappers preserve their public function names and scopes.
- `src/app/api/internal/menu-images/cleanup/route.ts` — duplicate crypto removed; GET/POST behavior preserved.
- `tests/unit/internal-auth.test.ts` — valid scope, missing/wrong/short credentials.

No endpoint, request/response DTO, HTTP status, error code, secret value, SQL/RPC action, or deployment configuration changed. The existing uncommitted `README.md` was not edited.

## Measurable reduction

The realtime route's policy/session/DTO block moved out of a 63-line handler into a named service function. Three copies of internal secret comparison now have one implementation. This is a boundary reduction, not a general-purpose abstraction layer.
