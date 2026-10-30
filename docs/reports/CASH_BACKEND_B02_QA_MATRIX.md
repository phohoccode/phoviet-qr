# B02 QA matrix

Final verification: 2026-10-30. Evidence files are scrubbed local-only JSON artifacts under `docs/reports/evidence/`. No hosted Supabase, live payOS, production migration or deployment is claimed.

| Area | Result | Evidence |
|---|---|---|
| B02 DB happy path, same existing pending order, cash receipt, payment projection, FIFO, outbox, pickup and revenue | PASS, 18 B02 DB tests | `CASH_BACKEND_B02_verify-focused_2026-10-30T03-37-18-949Z.json` |
| Same key at 20 and 50 concurrent confirmations | PASS | same focused evidence |
| 50 distinct keys racing one order | PASS | same focused evidence |
| Guest browser scope, owner role/store scope, spoofed paid/amount/store fields | PASS | same focused evidence; auth evidence below |
| Provider cancellation/reference/amount/link/zero-money checks and channel rotation | PASS | final focused DB evidence and final auth evidence |
| Migration replay, clean database, rollback transaction, CRLF, drift rejection, ACL and constraint validation | PASS, 1 test | final focused evidence |
| API auth, Origin, JSON schema, stable key and guest cookie guards; full auth suite | PASS, 69 tests / 12 files | `CASH_BACKEND_B02_auth-final_2026-10-30T03-33-31-952Z.json` |
| Existing payOS checkout/webhook/FIFO/pickup/revenue regression | PASS (38 tests) | `CASH_BACKEND_B02_payos-regression_2026-10-30T03-23-11-864Z.json` |
| Historical H01 receipt lookup/handoff/reconciliation after create retirement; create/quote/menu denied | PASS, 2 tests | final focused evidence |
| Selected backend regression: payments, realtime publisher/HTTP snapshots/fallback, revenue, table lifecycle | PASS, 82 tests / 14 files | `CASH_BACKEND_B02_backend-regressions_2026-10-30T03-33-31-964Z.json` |
| Unit suite | PASS, 244 tests / 33 files | `CASH_BACKEND_B02_unit-final_2026-10-30T03-33-31-965Z.json` |
| Route types and TypeScript on final source | PASS | `CASH_BACKEND_B02_verify-typecheck_2026-10-30T03-35-37-694Z.json`, `CASH_BACKEND_B02_verify-tsc_2026-10-30T03-36-24-628Z.json` |
| Strict lint/production build on final source | PASS | `CASH_BACKEND_B02_verify-lint_2026-10-30T03-35-40-367Z.json`, `CASH_BACKEND_B02_verify-build_2026-10-30T03-36-39-211Z.json` |
| `git diff --check` | PASS | final audit evidence |
| B02 customer/owner browser journey and audible notifications | NOT RUN | Gemini owns UI integration and browser acceptance |
| Live provider cancellation, webhook timing and hosted RLS | NOT MEASURED | production/staging approval required |

Required races are covered locally: bank wins, cash wins with late signed bank evidence, simultaneous bank/cash, rollback after final operation write, provider in-flight/partial/unknown, pause-after-checkout and pickup recovery failure.

Counts overlap: the selected backend regression includes focused suites. Do not sum them as unique tests. Final focused run has 21 tests: 18 B02 DB, 2 historical H01, 1 migration. Earlier failed artifacts remain immutable; final reruns supersede their verdicts. The dine-in fixture now supplies the existing exclusive-session claim rather than bypassing it.

Shared realtime regression proves the publisher, authorized snapshots and fallback locally; B02 DB tests prove canonical paid state and outbox topics. This does not claim a completed B02 cash browser journey. Existing H01 reports record six pre-existing UI failures; the global UI suite was not rerun for this backend-only change.

Existing regression scripts regenerate four legacy measurement files (`P4_C04_LOCAL_STRESS.json`, `I02_FIX01_PAYMENT_CHECKOUT50_TIMINGS.json`, `REALTIME_I01_LOCAL_HTTP_SNAPSHOT.json`, `REALTIME_QA01_HTTP_TRACE.json`). Final audit retains timestamped copies. These are test side effects, not production measurements or intentional changes to historical findings.
