# I02 FIX01 Codex test evidence

| Check | Command/artifact | Result |
|---|---|---|
| Baseline broad integration | `npx vitest run --config tests/integration/vitest.config.mts --reporter=json` / `I02_FIX01_broad_integration.json` | 28 files, 181 tests: 138 pass, 43 fail |
| Final broad integration | same command / `I02_FIX01_broad_integration_after.json` | 28 files, 181/181 pass, exit 0 |
| Orders + PIN | targeted JSON `I02_FIX01_orders_pin_final.json` | 26/26 pass |
| Owner queue + billing | `I02_FIX01_billing_queue_final.json` | 34/34 pass |
| Payments | `I02_FIX01_payment_full_final.json` | 26/26 pass; C04 100/100 real DB actions |
| Storage | `I02_FIX01_storage_runs.json` | before 3/5, after 5/5; owner hotfix 10/10 |
| Realtime | `I02_FIX01_REALTIME_WITHOUT_SCHEDULER.json`, `I02_FIX01_REALTIME_WITH_SCHEDULER.json` | prerequisite failure reproduced, then 1/1 pass |

Runtime target: Supabase API `http://127.0.0.1:15421`, local Docker database `supabase_db_qr-ordering-p1c02-local`, Node 22.13.1, npm 10.9.2, Docker 29.1.3. No mock runtime was used for these integration results. Unit/auth/UI/DB/typecheck evidence from I02 remains green; current lint exits 0.
