# API Performance P01 — QA matrix

Local validation on 2026-10-29. [Timestamped command ledger and browser artifact hashes](evidence/API_PERFORMANCE_P01_QA.json): 13 original groups plus the supplemental journey-browser group PASS. [Final verification](evidence/API_PERFORMANCE_P01_FINAL_VERIFICATION.json) confirms unchanged source hashes since the complete suite run. No deployment was performed. Signed local provider fixtures prove payment contracts, not external payOS latency.

| Check | Result | Evidence / coverage |
|---|---|---|
| Typecheck | PASS | `npm run typecheck`; final rerun after A/B |
| Lint | PASS | `npm run lint`; final rerun after A/B |
| Production build | PASS | Workspace build and both isolated A/B builds |
| Unit | PASS — 244 tests / 33 files | `npx vitest run --config tests/unit/vitest.config.mts`; final rerun |
| UI | PASS — 466 tests / 45 files | `npx vitest run --config tests/ui/vitest.config.mts`; final rerun |
| Auth | PASS — 55 tests / 10 files | `npx vitest run --config tests/auth/vitest.config.mts` |
| DB | PASS — 9 tests / 2 files | `npx vitest run --config tests/db/vitest.config.mts` |
| HTTP smoke | PASS — 13 cases | `npm run test:http`; production login/refresh/logout, nonmember/origin/privacy |
| Integration | PASS — 204 tests / 28 files | `npx vitest run --config tests/integration/vitest.config.mts`; payment, FIFO, bills, accuracy, menu, sessions, voice, Realtime |
| Cross-mode runtime | PASS — 22 cases | `node tests/integration/exclusive-session/i02-runtime.mjs`; Quick/PIN/GPS, 2/5/10/20-principal races, rollback, checkout race, holder/receipt isolation, recovery, ACL |
| Mounted Realtime browser | PASS — 12 cases | `npm run test:realtime:browser`; real socket outage + fallback, two guest PIN contexts, reload, bill/paid/explicit close/new-session isolation |
| Quick-PIN browser | PASS — 6 groups | `node tests/integration/payments/quick-pin-browser.mjs`; auth/throttle/reload/privacy |
| Renewal production browser | PASS — 4 groups | `node tests/integration/payments/renewal-browser.mjs`; HTTPS renewal/reload/HTTP authority |
| Chromium journey baseline | PASS — 54 samples | `node scripts/api-performance-p01-journeys.mjs`; 30 owner tab samples + 24 guest PIN/Quick menu/cart samples across desktop/mobile cold/warm; expected pre-auth bill 403 retained |
| Browser A/B | PASS — 12 entries per phase | Every entry 3 GETs before, 1 after; all 200 |
| HTTP A/B | PASS — 12 bursts per phase | 1/5/20/50 concurrent owners, three repeats; all 200 |
| Broad HTTP runtime | PASS — 96 runs | `node scripts/api-performance-p01-runtime.mjs`; 8 scenarios × 1/5/20/50 clients × 3 repeats; all expected 200/201 |
| Realtime matrix | PASS — 60 observations | Same runner; live/WS-outage/hidden/offline/resume, actual private sockets and production controller; max one active GET per controller |
| Read-only DB audit | PASS | `node scripts/api-performance-p01-db-audit.mjs`; 89 functions, 45 RLS tables, 18 policies, grants/indexes/jobs/statistics |
| Diff whitespace | PASS | `git diff --check` |

New regression tests in `tests/unit/clean-arch-b01-hooks.test.ts` cover initial entry and later re-entry, failed-read dedupe, effect cleanup/replay with shared in-flight state, confirmed shared CAS versions and publication after conflict refresh. The existing custom hook harness simulates replay; the production browser A/B independently validates real mounted request counts.

The parent supplies `ordering={null}` while it owns the read. Child hooks skip initial GETs even before the snapshot arrives. Standalone cards retain their own GET when the prop is omitted. PATCH and explicit conflict-recovery GETs remain valid separate operations.

The full-worktree checks include existing payment retry and reconciliation UI corrections described in [implementation](API_PERFORMANCE_P01_IMPLEMENTATION.md). Historical evidence files modified by other suites should be reviewed separately from the settings fix.

Realtime live/outage snapshots converged in every matrix observation; hidden/offline read counts were zero. The lifecycle inputs are supplied to the production controller by the runner; this is one snapshot scope per client, not a whole-dashboard or OS multi-tab benchmark. Resume counts exclude the first 300 ms and do not represent total reconnect traffic. The mounted 12-case suite separately proves UI fallback.

Two runtime attempts remain as evidence: HTTP APP_BASE_URL caused a local 500 (runner corrected to genuine HTTPS), and compressed create bursts hit the legitimate guest limiter (runner corrected with natural 61-second think time). App validation, assertions and rate limits were retained.

Staging/production latency, provider performance, sustained capacity, transient connection/lock peaks, nested SQL plans and field Web Vitals were not validated. No overall hosted PASS is claimed. See [release gate](API_PERFORMANCE_P01_RELEASE_GATE.md).
