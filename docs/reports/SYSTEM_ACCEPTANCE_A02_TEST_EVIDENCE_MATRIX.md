# SYSTEM ACCEPTANCE A02 — Test Evidence Matrix

Final A02 commit: current HEAD; source baseline: `5798eeb572eb65d6032d1093fca304a5f62e1c8b`. Concurrent evidence/test edits remain outside this commit and were preserved. Time shown in local evidence is Asia/Saigon unless an artifact declares UTC. Secrets, cookies, IDs and customer data are intentionally omitted.

| ID | Prerequisite / action | Expected | Actual / evidence | Result |
|---|---|---|---|---|
| Q-001 | Node/npm and lockfile | Node 22 / npm 10, lock consistent | `node v22.13.1`, `npm 10.9.2`, `npm ci` metadata present | PASS |
| Q-002 | `git status`, branch, HEAD | clean/classified source | `main`, current A02 report commit; concurrent working-tree edits preserved | PASS with warning |
| Q-003 | `npm run lint` | zero warnings | exit 0 | PASS |
| Q-004 | `npm run typecheck` | route typegen + tsc pass | exit 0 | PASS |
| Q-005 | unit suite | all unit/contract tests pass | 28 files, 198 tests | PASS |
| Q-006 | `npm run test:auth` | auth/error boundary tests pass | 9 files, 53 tests | PASS |
| Q-007 | UI Vitest suite | UI contract tests pass | 36 files, 376 tests; not browser | PASS (unit only) |
| Q-008 | `npm run test:db` | local Auth/RLS fixture pass | 2 files, 9 tests; loopback only | PASS (local) |
| Q-009 | realtime publisher test | migration/retry/idempotency fixture pass | 1 file, 6 tests | PASS (local) |
| Q-010 | payment HTTP smoke | synthetic signed retries/idempotency and private logs pass | PASS after preserving `api.request` log prefix; cleanup completed | PASS (local) |
| Q-011 | `npm audit --omit=dev --json` | no production advisories | total 0 | PASS |
| Q-012 | read-only local catalog | target, RLS, grants, health visible | pgcrypto only; pg_cron absent; RLS on sensitive tables; health counts zero | PASS (read-only local) |
| Q-013 | full integration suite | all current DB tests pass | observed failures across Realtime HTTP, billing, orders, owner queue, table-pin, storage, phase2; process interrupted | FAIL / incomplete |
| Q-014 | browser Chromium/mobile smoke | all flows and no harmful CSP violations | latest artifact FAIL: guest PIN input timeout; no mobile/hosted run | FAIL current / BLOCKED |
| Q-015 | security header response snapshots | headers on success/errors/redirect/401/403/404/500 | only source contract test; no server/host snapshot | BLOCKED |
| Q-016 | owner A/B, guest A/B, receipt/Storage/Realtime negative matrix | no cross-tenant leak on current reviewed DB | historical/local partial only; current migration drift prevents full matrix | BLOCKED |
| Q-017 | F002/F004 EXPLAIN before/after | same representative dataset and target | FIX02 synthetic artifact: F002 p95 51.226→0.390 ms; F004 18.265→0.099 ms; deployment not verified | PASS source artifact / BLOCKED deploy |
| Q-018 | F003 retention | approved policy + bounded cleanup | no policy/job | NOT RUN |
| Q-019 | F005 bill version | representative EXPLAIN/latency | FIX02 artifact says NOT_MEASURED | NOT RUN |
| Q-020 | scheduler/pg_cron | exactly one payment owner + named Realtime jobs and run logs | local pg_cron relation absent; remote unknown | BLOCKED |
| Q-021 | payment provider sandbox/live | signed callback and late/duplicate evidence | no provider network or money | NOT RUN |
| Q-022 | progressive load 20/50/100 current source | bounded RPS, errors, leaks, DB telemetry | only historical burst artifacts; no A02 run | NOT RUN |
| Q-023 | production build | safe build artifact | not run against unclassified env/target | NOT RUN |

## Reproduction pointers

Local-safe commands: `npm run lint`, `npm run typecheck`, `npx vitest run --config tests/unit/vitest.config.mts`, `npm run test:auth`, `npx vitest run --config tests/ui/vitest.config.mts`, `npm run test:db`, `npx vitest run --config tests/integration/vitest.config.mts tests/integration/realtime/publisher.test.ts`, and `node tests/integration/payments/http-smoke.mjs`. The full integration suite must run only after reconciling the local migration catalog with source; do not reset or migrate a remote target to make it pass.
