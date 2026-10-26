# TET QR QUICK + EXCLUSIVE I02 — implementation and QA

Date: 2026-10-26 Asia/Saigon. Target: source plus disposable/local Supabase only. Linked ref `ttolcfdaqgezbjadgtnk` was identified from local metadata but was not contacted or mutated.

## Delivered

`20261026000300_qr_quick_exclusive_i02.sql` adds owner controlled `PIN_REQUIRED`, `QR_QUICK`, and `QR_QUICK_WITH_LOCATION` settings with safe defaults, location policy validation, owner-only idempotent patching, stale-version checks, and mode-change audit. New sessions snapshot the policy; existing sessions retain their mode. QR Quick reuses I01 guest browser/grant/claim records and never preclaims. GPS is bounded assistance only and fails closed. Public projections expose only access booleans/state; private order/bill/receipt paths stay holder scoped.

The existing P5 executor was extended to keep a settled table in `checkout_pending`; `close` is a separate owner command. Paid is therefore not vacant. Close is locked/idempotent, requires a successful settlement and zero outstanding orders, and relies on existing receipt trigger/access proof. Admission OFF blocks new issuance/order attempts without revoking the holder's historical read path.

Server additions include `/api/public/table-sessions/authorize`, client adapters, new DTO fields/errors, and owner settings integration present in the worktree. No PIN environment variable, master PIN, client callback verification, URL credential, localStorage credential, or second claim model was added.

`20261026000400_i02_location_constraint_acl.sql` fixes a regression found by the real DB suite: PostgreSQL initializes CHECK-function permissions even for a name-only store update. It grants authenticated execution of the immutable JSON validator, which reads no rows; it grants no mode/location column update rights or access to business RPCs. Both migrations were applied only to the verified local database. Applied SQL was not rewritten.

## Audit and remaining limits

| Capability | Baseline → final source/local status |
|---|---|
| Owner GET/PATCH ordering settings | Existing P6 → DONE; extended with scoped mode, acknowledgment, reason, audit, version/idempotency |
| Effective entry policy | MISSING → DONE; immutable per-session snapshot; legacy PIN default |
| QR resolution / Quick capability | I01 PIN projection → DONE; Quick attempt-only issuance, GPS server validation |
| Holder claim / first-order idempotency | Existing I01 → DONE; reused transaction, grant/principal, lock order and constraints |
| Owner checkout / close | Existing auto-close settlement → DONE; payment and explicit release are separate |
| Error mapping / rate limit / audit | Existing infrastructure → DONE for I02 paths; inherited order/receipt limits remain |
| Guest receipt / device recovery | Existing I01/P5 → DONE in dedicated local runtime and HTTP evidence |
| Broadcast / polling | Existing owner-private outbox and authorized HTTP polling preserved; PARTIAL validation because the broad Realtime snapshot test times out |
| Presentation | Core Quick/paid-close Chromium cases PASS; PARTIAL overall: GPS customer authorization UI and complete owner mode-form interaction were not proven by this suite |

Local loopback Supabase uses port 15421 and Docker container `supabase_db_qr-ordering-p1c02-local`; runtime races use fresh disposable databases. The deployment baseline is the existing VPS/Docker/Nginx integration, not an assumed Vercel scheduler. No linked migration apply, remote load, reset, seed or deployment was performed.

## Evidence matrix

| Case | Result | Evidence |
|---|---|---|
| Legacy/default mode is PIN_REQUIRED | PASS | I02 disposable runtime owner policy test; local migration |
| Owner-only mode patch, acknowledgment, reason, audit, stale version, idempotency | PASS | `tests/integration/exclusive-session/i02-runtime.mjs` |
| Store B isolation and current-session policy pinning | PASS | Same runtime test |
| QR Quick resolve: zero PIN, no preclaim, attempt-only grant | PASS | Same runtime test |
| Holder refresh/additional order and B privacy | PASS | Same runtime test; B gets TABLE_IN_USE and no bill/order |
| GPS radius/accuracy validation | PASS | Same runtime test; missing/outside/low-accuracy cases |
| Emergency admission OFF and grant expiry | PASS | Same runtime test; no new issuance/order, historical bill preserved |
| 2/5/10/20 clients race one table | PASS | Same runtime test; one order/claim/ticket and loser TABLE_IN_USE |
| Five tables concurrently | PASS | Same runtime test; no deadlock, bounded local latency |
| Paid remains checkout_pending; explicit close; receipt isolation | PASS | Same runtime test; close replay idempotent |
| I01 regression runtime (20/50/100, rollback, recovery, RLS) | PASS (exit 0) | `runtime.mjs` now follows I02's explicit close before receipt assertions; historical auto-close expectation is not a current acceptance rule |
| Typecheck | PASS | `npm run typecheck`, exit 0 |
| Lint | PASS | `npm run lint`, exit 0 |
| Unit/auth | PASS (exit 0) | Unit: 29 files/205 tests; auth: 9 files/53 tests |
| UI suite | PASS (exit 0) | 41 files/414 tests; the four stale I02 owner expectations were updated to the shipped component contract |
| I02 HTTP API smoke | PASS (exit 0) | `tests/integration/exclusive-session/i02-http.mjs`; isolated Next + Chromium, 15 recorded checks covering owner settings, QR/authorize, race, checkout/close and receipt isolation |
| I02 browser acceptance | PASS (exit 0) | `TET_QR_QUICK_EXCLUSIVE_I02_BROWSER.json`; 12 cases, mobile widths 320–430px, no horizontal overflow |
| Real browser API evidence | PASS (exit 0) | `TET_QR_QUICK_EXCLUSIVE_I02_BROWSER_API.json`; HttpOnly cookie, owner patch, A/B 201/409, paid hold, explicit close, receipt isolation |
| DB/Auth/RLS transport suite | PASS (exit 0) | `npm run test:db`: 2 files/9 tests after the forward ACL correction |
| Existing broad integration suite | FAIL (exit 1) | 25 files/181 tests: 137 passed, 44 failed. Includes legacy multi-guest/pre-I01 fixtures, auto-close assertions, Storage projection mismatch, Realtime timeout and payment load timeout. These are unresolved suite failures; dedicated I02 evidence does not make this suite green |

## Status

DONE: mode setting model, owner guard/audit, policy pinning, QR Quick/GPS authorization, isolation/state projection, admission/rate limits, explicit paid→close state machine, API contract, local disposable race/security evidence, and real local HTTP/Chromium evidence.

PARTIAL: reconciliation of legacy integration/Storage/Realtime suites with I01/I02 semantics and diagnosis of timeout/load failures. Do not assume every failure is harmless or solely an outdated assertion. The dedicated I02 suite proves its listed cases, not overall acceptance.

MISSING/BLOCKED: deployed Ops migration reconciliation, hosted target verification, scheduler/Realtime/provider proof, and a production-like browser run against an approved staging target. No remote target was contacted.

Verdict: **CONDITIONAL GO for source/local backend; NO-GO for production/staging deployment**.

## Risk register

| Risk | Disposition |
|---|---|
| Copied static QR used remotely / spoofed GPS | Inherent limitation; explicit owner acknowledgment and immediate dine-in admission pause; never market as presence authentication |
| Stolen valid bearer cookie | HttpOnly/SameSite, bounded expiry, principal scoping, owner recovery/revocation; theft remains a residual risk |
| Hosted schema/function drift | Transactional source preflight; stop on mismatch and reconcile target before apply |
| Existing active sessions / paid but occupied tables | Pinned policy; paid retains checkout_pending; only explicit close releases |
| Broad integration failures and unproved GPS UI | Release blocker until reconciled and tested on an approved staging target |
| Proxy IP, Realtime, scheduler, payOS provider behavior | Existing paths preserved but deployment proof remains outstanding; no production GO |

Exact current worktree paths and SHA-256 hashes are recorded in `evidence/TET_QR_QUICK_EXCLUSIVE_I02_WORKTREE.json`, including concurrent Gemini presentation edits; this is an inventory, not an ownership claim. Raw command exit codes and final counts are in `evidence/TET_QR_QUICK_EXCLUSIVE_I02_COMMANDS.json`. Per-case runtime/browser JSON remains the primary behavioral evidence.
