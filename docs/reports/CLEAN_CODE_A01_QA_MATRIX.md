# CLEAN CODE A01 — QA matrix

Environment: Windows PowerShell, repository `E:\Project\QR-Ordering-PV`, Node/npm versions constrained by `package.json`, local Supabase Docker target for DB tests. No hosted or production target was mutated.

| Check | Scope | Result | Evidence |
|---|---|---|---|
| `npm run typecheck` | Next route type generation + TypeScript | **PASS**, exit 0 | Command output: route types generated successfully. |
| `npm run lint` | ESLint, max warnings 0 | **PASS**, exit 0 | Command output. |
| `npm run build` | Production Next build | **PASS**, exit 0 | 26 static pages generated; route table emitted. |
| `npm run test:auth` | Auth/security unit suite | **PASS**, 9 files / 53 tests | Vitest exit 0. |
| `npx vitest run --config tests/unit/vitest.config.mts` | Unit suite after refactor | **PASS**, 30 files / 207 tests | Vitest exit 0. Baseline before Batch 1: 29 files / 205 tests. |
| UI targeted Vitest | `daily-revenue-report.test.ts`, `menu-flow.test.ts` | **PASS**, 2 files / 32 tests | Vitest UI config, exit 0. |
| R01 DB integration | `tests/integration/reports/daily-revenue.test.ts` | **PASS**, 1 file / 3 tests | Local Docker PostgreSQL, exit 0; existing evidence also in `docs/reports/evidence/R01_daily_revenue_integration_final.json`. |
| `npm audit --omit=dev --json` | Production dependency advisories | **PASS**, 0 vulnerabilities | npm audit JSON output. |
| `supabase migration list --local` | Local migration state | **PASS**, 34/34 applied through `20261027000700` | CLI output. |
| `supabase migration list --linked` | Linked hosted migration state | **BLOCKED**, 24/34 applied; 10 pending | CLI output; no apply attempted. |
| Full DB/payment/browser/load/hosted suites | Scope requiring broader infrastructure | **NOT RUN / BLOCKED** | They require additional local services, browser session, staging or hosted authorization; no PASS inferred. |

The initial targeted command accidentally used the unit config for UI paths and returned “No test files found”; this was corrected by running the UI config, which passed 32/32. The failed command was a harness selection error, not an application regression.
