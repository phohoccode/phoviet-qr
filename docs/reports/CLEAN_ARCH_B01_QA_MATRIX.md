# CLEAN ARCH B01 - QA matrix

## Environment and evidence rules

Local worktree on main / HEAD 27ce98b; Windows, Node 22.13.1, npm 10.9.2, Next 16.4.2, React 19.3.1, TypeScript 5.9.3, Vitest 5.0.5. Integration/DB/HTTP use the project local Supabase at 127.0.0.1:15421 and PostgreSQL in Docker. Browser suites use real Chromium 156 and isolated Next development apps with real local Auth/cookies/DB. Provider HTTP fixtures use local signatures; two integration scenarios spy/mock PayosGateway to simulate timeout/concurrency. Their DB/services remain real. This is not live-provider E2E evidence. No hosted backend is covered.

PASS means the stated command exited zero for its stated scope; FAIL is retained even when superseded. NOT RUN means no execution; BLOCKED means an environment/scope boundary prevents the claim. Unit hook adapters/React host are mocked deterministically and are not integration evidence. UI Vitest tests are contract/render checks, not mounted real-browser coverage. Some PowerShell native stderr is rendered as NativeCommandError in integration logs (Supabase informational output); the suite exited zero with all 191 tests passing.

Raw PowerShell redirected logs are UTF-16 BOM; JSON/source/reports are UTF-8. Date strings use UTC in JSON and Asia/Saigon in many console logs.

## Final source gates

These source checks were rerun after the final owner bill refresh extraction; later Realtime fixture edits are test-only and receive a final lint/diff check.

| Check / exact command | Result | Exit / counts | Evidence |
|---|---|---|---|
| npm run typecheck | PASS | 0 | [typecheck](evidence/CLEAN_ARCH_B01_TYPECHECK.log) |
| npm run lint | PASS | 0, max-warnings=0 | [lint](evidence/CLEAN_ARCH_B01_LINT_FINAL.log) |
| npm run build | PASS | 0, Next production compilation and route generation | [build](evidence/CLEAN_ARCH_B01_BUILD_FINAL.log) |
| npx vitest run --config tests/unit/vitest.config.mts | PASS | 0; 231/231 in 33 files | [unit](evidence/CLEAN_ARCH_B01_UNIT_FINAL.log) |
| npm run test:auth | PASS | 0; 55/55 in 10 files, final source rerun | [auth](evidence/CLEAN_ARCH_B01_AUTH.log) |
| npx vitest run --config tests/ui/vitest.config.mts | PASS | 0; 466/466 in 45 files | [UI](evidence/CLEAN_ARCH_B01_UI_FINAL.log) |
| npx vitest run --config tests/unit/vitest.config.mts tests/unit/clean-arch-b01-hooks.test.ts tests/unit/customer-active-order-sync.test.ts | PASS | 0; 22/22 in 2 files, included in final 231 | [hooks](evidence/CLEAN_ARCH_B01_HOOKS.log) |
| node scripts/clean-arch-audit.mjs | PASS | 0; 277 files; no detected runtime cycles/client-server leaks/unsafe assertion patterns; no imported adapter call in component TSX | [inventory](evidence/CLEAN_ARCH_B01_SOURCE_INVENTORY.json) |
| node scripts/clean-arch-metrics.mjs | PASS | 0; 19 measured components | [metrics](evidence/CLEAN_ARCH_B01_METRICS.json) |
| git diff --check | PASS | 0; final source/report check, repeated at handoff | [final verification](evidence/CLEAN_ARCH_B01_FINAL_VERIFICATION.json), `sourceChecks.diffCheck` |

No skip/fail is reported by the final Vitest summaries. Counts from different suites are not summed into an E2E total; they overlap coverage.

## Real local backend and browsers

Backend suites predate the final client-only scoped bill read change. Server/SQL/payment/claim boundaries were not edited by that final change; repeating all backend suites was not justified. Lifecycle browser was rerun afterward.

| Command | Result | Exit / scope | Evidence |
|---|---|---|---|
| npx vitest run --config tests/integration/vitest.config.mts | PASS | 0; 191/191, 27 files, 429.32s; real DB, serial files | [integration](evidence/CLEAN_ARCH_B01_INTEGRATION.log) |
| npm run test:db | PASS | 0; 9/9, 2 files | [DB](evidence/CLEAN_ARCH_B01_DB.log) |
| node tests/integration/payments/http-smoke.mjs | PASS | 0; auth/CSRF, gates, wrong pickup code, 20 webhook ACKs/one ledger-ticket-credential, 20 completion replays/one audit-outbox, lost response/conflicts/privacy | [payment HTTP](evidence/CLEAN_ARCH_B01_PAYMENT_HTTP.log) |
| node tests/integration/exclusive-session/clean-code-a02-owner-ui-browser.mjs --b01 | PASS | 0; 8/8; login/table QR, variant create, edit/upload, category/table create, report filters/future, takeaway QR create; zero reported console errors | [owner JSON](evidence/CLEAN_ARCH_B01_OWNER_BROWSER.json), [log](evidence/CLEAN_ARCH_B01_OWNER_BROWSER_FINAL.log) |
| node tests/integration/table-session-lifecycle-browser.mjs | PASS | 0; UI1-UI10, after final client source change | [lifecycle log](evidence/CLEAN_ARCH_B01_LIFECYCLE_BROWSER_FINAL.log), [JSON](evidence/TABLE_SESSION_LIFECYCLE_FIX02_BROWSER_E2E.json) |
| node tests/integration/exclusive-session/i02-browser-acceptance.mjs | PASS | 0; 16/16 real-browser cases | [I02 log](evidence/CLEAN_ARCH_B01_QR_QUICK_BROWSER.log), [JSON](evidence/TET_QR_QUICK_EXCLUSIVE_I02_BROWSER.json) |
| node tests/integration/realtime/private-broadcast.mjs | PASS | 0; real private channels/isolation/rollback/rejoin/revocation/scheduler and 100-event probe; reapplies existing local Realtime migrations as part of its fixture | [Broadcast log](evidence/CLEAN_ARCH_B01_PRIVATE_BROADCAST.log) |
| node tests/integration/realtime/browser-acceptance.mjs | PASS | 0; 12/12; actual private frame -> authorized GET -> DOM, WS outage fallback, paid/explicit close/receipt/reload/S1-S2 isolation | [Realtime final log](evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_FINAL.log), [JSON](evidence/REALTIME_QA01_BROWSER.json) |

## Regression matrix

| Invariant | Evidence and limits |
|---|---|
| Expired/empty session close then fresh open | Lifecycle UI1/UI2/UI6: real owner list/detail/close/refresh/open; new session identity |
| Unpaid and paid-but-occupied protection | UI3/UI4/UI7 and I02 settlement/explicit-close cases; no zero-value receipt from empty close |
| Stale owner/multiple tabs | UI5/UI7 and hook 409 refetch/intent replay; newer bill snapshot preserved |
| PIN rotation does not extend TTL | UI8; session-scoped reveal race hook; UI9 session isolation |
| QR Quick/PIN/GPS snapshot policy | I02 16 cases including no preclaim, setting changes, location gates and PIN denial |
| Exclusive first accepted order | I02 simultaneous A/B, loser TABLE_IN_USE/privacy, holder reload/additional order, retry idempotency |
| Dine-in/takeaway/FIFO/payment | Real integration/DB and signed local HTTP enforce queue/payment gates, atomic replay and privacy |
| Menu variants/upload/storage | Real owner browser create/edit/upload; hook stale-upload/removal guards; existing server storage integration |
| Revenue authority and timezone | Full UI/report integration including Vietnam day/channel/category/refund limits; no changed arithmetic; report browser |
| Realtime hints/fallback | Private Broadcast, integration and I02 pass; aggregate browser final status recorded separately, not inferred |
| Voice/cart/accessibility | Existing unit/UI suites cover selectors/runtime/cart and semantic contracts; real browsers check responsive widths/Escape/focus where scripted. No screen-reader certification |
| Cleanup/races | Actual extracted hooks tested with deterministic host/adapters: abort/dedup/unsubscribe/timers, exact uncertain retry, scoped late responses and expiry once/deadline |

## Baseline and failed-run triage

- Initial full UI: **463 passed / 3 failed**, [raw initial log](evidence/CLEAN_ARCH_B01_UI.log). HEAD contained an unconditional second return-null in DailyRevenueReconciliationBanner. The narrow fix restores existing warning JSX; final full UI is 466/466. This baseline defect was not hidden by changing assertions.
- Initial Realtime browser: three cases passed, then stale guest-B fallback order received the correct 409 TABLE_IN_USE. [Initial JSON](evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_BASELINE.json), [log](evidence/CLEAN_ARCH_B01_REALTIME_BROWSER.log). The fixture now explicitly asserts B denial and uses holder A.
- Next run: six cases passed, then paid-but-occupied receipt correctly returned 409 RECEIPT_NOT_READY. [Receipt fixture JSON](evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_RECEIPT_FIXTURE.json), [log](evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_RECEIPT_FIXTURE.log). Fixture now asserts pre-close 409 and explicitly closes before immutable receipt/reopen checks.
- Two later runs timed out waiting for order.accepted frames although outbox rows were published and the session-opened frame arrived. [WS run](evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_TRANSIENT_WS.json), [repeat](evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_WS_REPEAT.json); matching .log files are retained. The dedicated real Broadcast test passes. The browser now timestamps joins/replies and establishes a fresh acknowledged private owner join plus authorized GET after guest setup before measuring live delivery. This is an explicit measurement precondition, not removal of the real frame/GET/DOM assertion. A run with this barrier passed the actual frame/GET/DOM and fallback/payment/receipt stages, then exposed the separate pre-claim fixture below. Arbitrary events during a rejoin gap are not covered by this live-delivery measurement; fallback is tested separately. Final result is recorded in the release gate.

- A subsequent run passed ten cases, then S2 private bill access before its first order correctly returned 403 SESSION_REQUIRED. [Pre-claim fixture JSON](evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_PRECLAIM_FIXTURE.json) and matching log are preserved. The final fixture checks the empty S2 bill as owner, asserts guest pre-claim denial, creates its first real order, and verifies the new holder sees only that order while S1 receipt access remains isolated. Final corrected run exited zero with all 12 cases passing. Expected 403 browser resource messages and development report-only CSP warnings remain in its raw log; no zero-console-error claim is made for this suite.

## Not run / blocked claims

| Claim | Status | Reason |
|---|---|---|
| Separate auth/menu/orders/billing standalone HTTP scripts in this B01 run | NOT RUN | Covered paths have integration/payment/browser evidence, but those commands are not claimed as rerun |
| Comparative bundle size/runtime speed/render count | NOT MEASURED | No equivalent before/after runtime benchmark |
| Pixel comparison/screen-reader certification | NOT RUN | Two mobile images inspected; no pixel baseline or complete assistive-tech audit |
| Live payOS/provider health | BLOCKED / out of authorized environment | Local fixtures only; baseline connection simulation is B01-020 |
| Linked Supabase/staging migration and RLS parity | NOT RUN | No remote mutation or hosted audit in B01; prior migration-gap reports are not fresh evidence |
| Production HTTPS cookies, deployed scheduler/Realtime, capacity and production release | NOT RUN | Local HTTP and small local probes do not establish these claims |

Mobile artifacts visually inspected: [report](evidence/CLEAN_ARCH_B01_REPORT_MOBILE.png), [settings](evidence/CLEAN_ARCH_B01_SETTINGS_MOBILE.png). No observed horizontal overflow in those images; I02 additionally checks 320/375/390/430 widths. See [release gate](CLEAN_ARCH_B01_RELEASE_GATE.md) for final local versus hosted verdicts.
