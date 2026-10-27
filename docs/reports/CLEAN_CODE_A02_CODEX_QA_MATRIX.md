# CLEAN CODE A02 — QA matrix

Environment: Windows PowerShell, Node 22.13.1, local Supabase Docker target where integration tests require it. Branch `clean-code-a02-codex`. No linked/hosted DB writes, deploy, push or migration apply.

| Command | Result | Evidence / scope |
|---|---|---|
| `npm run typecheck` | **PASS**, exit 0 | Next route types generated; TypeScript completed. |
| `npm run lint` | **PASS**, exit 0 | ESLint max warnings 0. |
| `npm run build` | **PASS**, exit 0 | Production build compiled and generated 26 pages. |
| `npm run test:auth` | **PASS**, 10 files / 55 tests | Includes Realtime route and internal cleanup route characterization. |
| `npx vitest run --config tests/unit/vitest.config.mts` | **PASS**, 31 files / 209 tests | Includes new internal-auth tests; A01 final baseline was 30/207. |
| Targeted Realtime + secret tests | **PASS**, 3 files / 9 tests | Realtime route 4 tests plus secret wrapper/helper and cleanup route tests. |
| `node tests/integration/payments/http-smoke.mjs` | **PASS** | Real local HTTP server: internal reconcile 401/200, webhook signature/dedup, pickup/idempotency and private logs. |
| `git diff --check` | **PASS** | No whitespace errors. |
| I01/I02 race/browser suites | **NOT RUN** | No change to claim/session code; additional browser/provider run is not required to validate these server-only slices and would need a separate controlled run. |
| Full hosted/staging matrix | **BLOCKED / NOT RUN** | No authorized target or hosted evidence. |

The first concurrent payment smoke attempt failed because it launched its own Next build while `npm run build` was running concurrently. The smoke test was rerun sequentially and passed; this was a harness scheduling issue, not an application failure.

## Contract comparison

For the changed Realtime route, before/after tests verify: valid owner 200 with sanitized authorization DTO; disabled 200 without token; guest/foreign origin/query 401/403/400; mismatched/expired native session 401. For internal jobs, tests verify missing/wrong/short credentials fail and the correct scoped Bearer secret succeeds; the real HTTP smoke verifies the reconcile route's 401/200 behavior.
