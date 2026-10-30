# D01 reference graph (dry-run)

Scan scope: toàn repository ở dạng text, loại trừ `.git`, `node_modules`, `.next`, build outputs và thư mục output D01. Markdown links, file links, đường dẫn tương đối/đầy đủ và basename được phân biệt; chỉ các match `link-resolved`, `full-path`, `relative-path` được tính là inbound reference đã kiểm chứng. URL ngoài repo không được fetch.

## Summary

- Documents with verified inbound matches: **256**
- Documents with no verified inbound match (orphan candidates, not deletion proof): **71**
- Broken local Markdown links: **3**
- Raw missing artifact references: **9**
- External URLs not fetched: **8**
- Local `file:///`/absolute links scanned: **67** (existing targets **64**)
- Exact duplicate hash groups: **1**
- Near-duplicate pairs above the bounded threshold: **0**
- Hidden entries under `docs/`: **0**; symlinks: **0**

## Highest inbound references

| Document | Inbound | Referenced by |
|---|---:|---|
| `docs/contracts/types.ts` | 46 | `docs/contracts/API_CONTRACT_V1.md:5`; `docs/contracts/DOMAIN_MODEL.md:11`; `docs/contracts/EXAMPLES.md:3`; `docs/contracts/OPEN_QUESTIONS.md:27`; `docs/contracts/P2_C02_MENU_ADDENDUM.md:8`; `docs/contracts/P2_C03_CART_ADDENDUM.md:13`; `docs/contracts/P2_C03_CART_ADDENDUM.md:7`; `docs/contracts/P3_C01_ORDER_ADDENDUM.md:3`; `docs/contracts/P5_SESSION_BILLING.md:15`; `docs/contracts/REALTIME_I01_EVENT_DELIVERY_CONTRACT.md:12`; `docs/contracts/REALTIME_I01_EVENT_DELIVERY_CONTRACT.md:13`; `docs/contracts/STATE_MACHINES.md:3`; `docs/design/COMPONENT_MAP.md:5`; `docs/design/P3_G01_CONTRACT_REQUESTS.md:13`; `docs/design/SCREEN_SPEC_V1.md:101`; `docs/design/SCREEN_SPEC_V1.md:35`; `docs/design/SCREEN_SPEC_V1.md:5`; `docs/design/UX_STATE_MATRIX.md:5`; `docs/handoffs/P4_C03_CODEX_PICKUP_HANDOFF.md:32`; `docs/handoffs/P4_C04_CODEX_TAKEAWAY_E2E_QA_REPORT.md:36`; `docs/handoffs/P6_C02_CODEX_LOAD_RATE_LIMIT_ADMISSION_REPORT.md:57`; `docs/handoffs/R01_DAILY_REVENUE_CODEX_CONTRACT.md:9`; `docs/integration/OWNER_TABLE_OCCUPANCY_AUDIT.md:39`; `docs/integration/P1_C01_HANDOFF.md:47`; `docs/integration/P1_C01_VERIFICATION.md:69`; `docs/integration/P1_C03_PHASE2_READINESS.md:44`; `docs/integration/P2_C02_MENU_HANDOFF.md:93`; `docs/integration/P2_C04_CONTRACT_CHANGE_REQUEST.md:3`; `docs/integration/P2_C05_CODEX_READINESS.md:70`; `docs/integration/P2_C05_PHASE3_HANDOFF.md:7`; `docs/integration/P3_C02_OWNER_QUEUE_HANDOFF.md:7`; `docs/integration/P3_C03_CODEX_E2E_HANDOFF.md:71`; `docs/reports/CLEAN_ARCH_B01_IMPLEMENTATION_REPORT.md:152`; `docs/reports/HYBRID_TAKEAWAY_CASH_H01_IMPLEMENTATION.md:21`; `docs/reports/P5_HF01_GEMINI_PAID_RECEIPT_THANKYOU_UI_REPORT.md:76`; `docs/reports/TABLE_SESSION_LIFECYCLE_FIX01_CODEX_IMPLEMENTATION.md:11`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_final-audit_2026-10-30T02-39-04-409Z.json:24`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_final-audit_2026-10-30T02-39-36-869Z.json:24`; `docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_WORKTREE.json:8`; `src/components/customer/cart/types.ts:5` (+6 more) |
| `docs/reports/evidence/REALTIME_QA01_BROWSER.json` | 17 | `docs/reports/CLEAN_ARCH_B01_IMPLEMENTATION_REPORT.md:159`; `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:43`; `docs/reports/SYSTEM_ACCEPTANCE_A02_CODEX_FINAL_REPORT.md:42`; `docs/reports/SYSTEM_ACCEPTANCE_A02_PERFORMANCE_AND_REALTIME_RESULTS.md:15`; `docs/reports/VOICE_I02_CODEX_SMART_VOICE_IMPLEMENTATION_QA_REPORT.md:41`; `docs/reports/evidence/API_PERFORMANCE_P01_QA.json:227`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:11`; `docs/reports/evidence/CLEAN_ARCH_B01_REALTIME_BROWSER.log:60`; `docs/reports/evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_FINAL.log:35`; `docs/reports/evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_PRECLAIM_FIXTURE.log:87`; `docs/reports/evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_RECEIPT_FIXTURE.log:85`; `docs/reports/evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_TRANSIENT_WS.log:58`; `docs/reports/evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_WS_REPEAT.log:58`; `tests/integration/realtime/browser-acceptance.mjs:33`; `tests/integration/realtime/browser-acceptance.mjs:375`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_DIFF_STAT.txt:8`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:8` |
| `docs/contracts/validate_contracts.py` | 15 | `docs/contracts/EXAMPLES.md:3`; `docs/contracts/OPEN_QUESTIONS.md:26`; `docs/contracts/P0_C02_REVIEW.md:79`; `docs/handoffs/P4_C01_CODEX_PAYMENT_HANDOFF.md:53`; `docs/handoffs/P4_C04_CODEX_TAKEAWAY_E2E_QA_REPORT.md:127`; `docs/handoffs/P4_G03_GEMINI_PICKUP_UI_HANDOFF.md:116`; `docs/integration/P1_C01_HANDOFF.md:49`; `docs/integration/P1_C01_VERIFICATION.md:45`; `docs/integration/P2_C02_REVIEW.md:39`; `docs/integration/P2_C04_REVIEW.md:56`; `docs/integration/P2_C05_CODEX_READINESS.md:170`; `docs/integration/P2_HF01_CODEX_PIN_HANDOFF.md:79`; `docs/integration/P3_C01_ORDER_FIFO_HANDOFF.md:129`; `docs/integration/P3_C02_OWNER_QUEUE_HANDOFF.md:145`; `docs/integration/P3_C03_CODEX_E2E_HANDOFF.md:159` |
| `docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_BROWSER.json` | 11 | `docs/handoffs/TET_QR_QUICK_EXCLUSIVE_I02_GEMINI_CODEX_INTEGRATION_NOTES.md:72`; `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:41`; `docs/reports/I02_FIX01_GEMINI_BROWSER_ACCEPTANCE.md:6`; `docs/reports/I02_FIX01_GEMINI_RELEASE_GATE.md:41`; `docs/reports/I02_FIX01_GEMINI_RELEASE_GATE.md:78`; `docs/reports/TET_QR_QUICK_EXCLUSIVE_I02_GEMINI_BROWSER_QA.md:27`; `docs/reports/TET_QR_QUICK_EXCLUSIVE_I02_GEMINI_BROWSER_QA.md:7`; `docs/reports/TET_QR_QUICK_EXCLUSIVE_I02_GEMINI_BROWSER_QA.md:88`; `docs/reports/evidence/CLEAN_ARCH_B01_QR_QUICK_BROWSER.log:56`; `docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_WORKTREE.json:178`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:10` |
| `docs/handoffs/evidence/P4_C04_LOCAL_STRESS.json` | 10 | `docs/handoffs/P4_C04_CODEX_TAKEAWAY_E2E_QA_REPORT.md:137`; `docs/reports/CLEAN_ARCH_B01_IMPLEMENTATION_REPORT.md:154`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:7`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_snapshot_2026-10-30T02-24-25-673Z_P4_C04_LOCAL_STRESS.json:3`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_snapshot_2026-10-30T02-38-26-664Z_P4_C04_LOCAL_STRESS.json:3`; `docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_WORKTREE.json:13`; `scripts/h01-preserve-regression-evidence.mjs:4`; `tests/integration/payments/payments.test.ts:719`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_DIFF_STAT.txt:3`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:3` |
| `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX01_BROWSER_E2E.json` | 9 | `docs/handoffs/TABLE_SESSION_LIFECYCLE_FIX01_GEMINI_BACKEND_HANDOFF.md:46`; `docs/reports/TABLE_SESSION_LIFECYCLE_FIX01_CODEX_QA.md:16`; `docs/reports/TABLE_SESSION_LIFECYCLE_FIX01_GEMINI_BROWSER_QA.md:113`; `docs/reports/TABLE_SESSION_LIFECYCLE_FIX01_GEMINI_BROWSER_QA.md:9`; `docs/reports/TABLE_SESSION_LIFECYCLE_FIX01_GEMINI_RELEASE_GATE.md:19`; `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_QA_MATRIX.md:22`; `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_BROWSER_E2E.log:63`; `tests/integration/table-session-lifecycle-browser.mjs:645`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:109` |
| `docs/reports/API_PERFORMANCE_P01_BEFORE_AFTER.md` | 8 | `docs/reports/API_PERFORMANCE_P01_BASELINE_BENCHMARK.md:30`; `docs/reports/API_PERFORMANCE_P01_BASELINE_BENCHMARK.md:36`; `docs/reports/API_PERFORMANCE_P01_CALL_GRAPH.md:123`; `docs/reports/API_PERFORMANCE_P01_FULL_AUDIT.md:17`; `docs/reports/API_PERFORMANCE_P01_FULL_AUDIT.md:25`; `docs/reports/API_PERFORMANCE_P01_IMPLEMENTATION.md:38`; `docs/reports/API_PERFORMANCE_P01_RELEASE_GATE.md:3`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:25` |
| `docs/reports/evidence/API_PERFORMANCE_P01_RUNTIME.json` | 8 | `docs/reports/API_PERFORMANCE_P01_BASELINE_BENCHMARK.md:36`; `docs/reports/API_PERFORMANCE_P01_BEFORE_AFTER.md:49`; `docs/reports/API_PERFORMANCE_P01_BEFORE_AFTER.md:74`; `docs/reports/API_PERFORMANCE_P01_FULL_AUDIT.md:25`; `docs/reports/API_PERFORMANCE_P01_RELEASE_GATE.md:23`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:37`; `scripts/api-performance-p01-runtime.mjs:244`; `scripts/api-performance-p01-runtime.mjs:37` |
| `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_BROWSER_E2E.json` | 8 | `docs/handoffs/TABLE_SESSION_LIFECYCLE_FIX02_GEMINI_CODEX_HANDOFF.md:39`; `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:40`; `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_GEMINI_BROWSER_ACCEPTANCE.md:9`; `docs/reports/evidence/CLEAN_ARCH_B01_LIFECYCLE_BROWSER_FINAL.log:62`; `tests/integration/table-session-lifecycle-browser.mjs:646`; `tests/integration/table-session-lifecycle-browser.mjs:647`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:112`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_LIFECYCLE_BROWSER.log:62` |
| `docs/reports/evidence/REALTIME_I01_LOCAL_HTTP_SNAPSHOT.json` | 7 | `docs/reports/REALTIME_I01_CODEX_IMPLEMENTATION_QA_REPORT.md:29`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:10`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_snapshot_2026-10-30T02-24-25-673Z_REALTIME_I01_LOCAL_HTTP_SNAPSHOT.json:3`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_snapshot_2026-10-30T02-38-26-664Z_REALTIME_I01_LOCAL_HTTP_SNAPSHOT.json:3`; `scripts/h01-preserve-regression-evidence.mjs:4`; `tests/integration/realtime/http-snapshot.test.ts:178`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:6` |
| `docs/reports/evidence/REALTIME_QA01_HTTP_TRACE.json` | 7 | `docs/reports/REALTIME_QA01_CODEX_ACCEPTANCE_REPORT.md:85`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:12`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_snapshot_2026-10-30T02-24-25-673Z_REALTIME_QA01_HTTP_TRACE.json:3`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_snapshot_2026-10-30T02-38-26-664Z_REALTIME_QA01_HTTP_TRACE.json:3`; `scripts/h01-preserve-regression-evidence.mjs:4`; `tests/integration/realtime/http-snapshot.test.ts:184`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:9` |
| `docs/contracts/P5_CLOSED_SESSION_RECEIPTS.md` | 6 | `README.md:78`; `docs/contracts/API_CONTRACT_V1.md:373`; `docs/contracts/DOMAIN_MODEL.md:64`; `docs/contracts/P5_SESSION_BILLING.md:95`; `docs/contracts/STATE_MACHINES.md:138`; `docs/reports/P5_HF01_CODEX_CLOSED_SESSION_RECEIPT_REPORT.md:46` |
| `docs/contracts/P5_SESSION_BILLING.md` | 6 | `docs/contracts/API_CONTRACT_V1.md:375`; `docs/contracts/DOMAIN_MODEL.md:62`; `docs/contracts/STATE_MACHINES.md:136`; `docs/handoffs/P5_C01_CODEX_DINEIN_SESSION_SETTLEMENT_REPORT.md:43`; `docs/handoffs/P5_C01_CODEX_DINEIN_SESSION_SETTLEMENT_REPORT.md:9`; `docs/handoffs/P5_C02_CODEX_DINEIN_SETTLEMENT_QA_REPORT.md:24` |
| `docs/contracts/fixtures/menu-public.json` | 6 | `docs/contracts/P2_C02_MENU_ADDENDUM.md:39`; `docs/contracts/P2_C03_CART_ADDENDUM.md:37`; `docs/contracts/fixtures/cart-scenarios.json:2`; `docs/integration/P2_C02_MENU_HANDOFF.md:65`; `docs/integration/P2_C05_CODEX_READINESS.md:86`; `tests/unit/cart/fixtures.ts:7` |
| `docs/reports/evidence/API_PERFORMANCE_P01_QA.json` | 6 | `docs/reports/API_PERFORMANCE_P01_FULL_AUDIT.md:23`; `docs/reports/API_PERFORMANCE_P01_QA_MATRIX.md:3`; `docs/reports/API_PERFORMANCE_P01_RELEASE_GATE.md:23`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:36`; `scripts/api-performance-p01-qa.mjs:27`; `scripts/api-performance-p01-qa.mjs:71` |
| `docs/reports/evidence/I02_FIX01_PAYMENT_CHECKOUT50_TIMINGS.json` | 6 | `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:8`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_snapshot_2026-10-30T02-24-25-673Z_I02_FIX01_PAYMENT_CHECKOUT50_TIMINGS.json:3`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_snapshot_2026-10-30T02-38-26-664Z_I02_FIX01_PAYMENT_CHECKOUT50_TIMINGS.json:3`; `scripts/h01-preserve-regression-evidence.mjs:4`; `tests/integration/payments/payments.test.ts:141`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:5` |
| `docs/handoffs/TABLE_SESSION_LIFECYCLE_FIX01_API_CONTRACT.md` | 5 | `docs/handoffs/TABLE_SESSION_LIFECYCLE_FIX01_GEMINI_BACKEND_HANDOFF.md:26`; `docs/handoffs/TABLE_SESSION_LIFECYCLE_FIX01_GEMINI_BACKEND_HANDOFF.md:6`; `docs/handoffs/TABLE_SESSION_LIFECYCLE_FIX02_GEMINI_CODEX_HANDOFF.md:16`; `docs/handoffs/TABLE_SESSION_LIFECYCLE_FIX02_GEMINI_CODEX_HANDOFF.md:7`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:39` |
| `docs/handoffs/TET_QR_QUICK_EXCLUSIVE_I02_CODEX_CONTRACT.md` | 5 | `docs/handoffs/I02_FIX01_BACKEND_FRONTEND_HANDOFF.md:3`; `docs/handoffs/TET_QR_QUICK_EXCLUSIVE_I02_GEMINI_CODEX_INTEGRATION_NOTES.md:16`; `docs/handoffs/TET_QR_QUICK_EXCLUSIVE_I02_GEMINI_CODEX_INTEGRATION_NOTES.md:8`; `docs/reports/TET_QR_QUICK_EXCLUSIVE_I02_GEMINI_UI_IMPLEMENTATION.md:7`; `docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_WORKTREE.json:143` |
| `docs/reports/evidence/CLEAN_ARCH_B01_SOURCE_INVENTORY.json` | 5 | `docs/reports/CLEAN_ARCH_B01_BEFORE_AFTER_METRICS.md:7`; `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:24`; `scripts/clean-arch-audit.mjs:113`; `scripts/clean-arch-metrics.mjs:29`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:103` |
| `docs/audits/VOICE_A01_GEMINI_NOTIFICATION_UX_AUDIT.md` | 4 | `docs/audits/VOICE_A01_CODEX_EVENT_TECHNICAL_AUDIT.md:260`; `docs/audits/VOICE_A01_CODEX_EVENT_TECHNICAL_AUDIT.md:27`; `docs/contracts/VOICE_NOTIFICATION_EVENT_PROPOSAL.md:146`; `docs/design/VOICE_A01_SPEECH_UX_SPEC.md:5` |
| `docs/handoffs/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_GEMINI_HANDOFF.md` | 4 | `docs/handoffs/TABLE_SESSION_LIFECYCLE_FIX02_GEMINI_CODEX_HANDOFF.md:16`; `docs/handoffs/TABLE_SESSION_LIFECYCLE_FIX02_GEMINI_CODEX_HANDOFF.md:8`; `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_IMPLEMENTATION.md:29`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:41` |
| `docs/integration/P1_C02_AUTH_HANDOFF.md` | 4 | `README.md:70`; `docs/integration/P1_C02_DB_NOTES.md:32`; `docs/integration/P1_C02_REVIEW.md:84`; `docs/integration/P1_C03_PHASE2_READINESS.md:38` |
| `docs/integration/P2_C04_MIGRATION_PREFLIGHT.md` | 4 | `docs/integration/P2_C04_RESOLVER_MIGRATION_AUDIT.md:89`; `docs/integration/P2_C04_TABLE_QR_HANDOFF.md:121`; `docs/integration/P2_C04_TAKEAWAY_500_AUDIT.md:37`; `docs/integration/P2_C05_CODEX_READINESS.md:155` |
| `docs/reports/API_PERFORMANCE_P01_RELEASE_GATE.md` | 4 | `docs/reports/API_PERFORMANCE_P01_BASELINE_BENCHMARK.md:30`; `docs/reports/API_PERFORMANCE_P01_FULL_AUDIT.md:18`; `docs/reports/API_PERFORMANCE_P01_QA_MATRIX.md:38`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:31` |
| `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md` | 4 | `docs/reports/CLEAN_ARCH_B01_REFACTOR_PLAN.md:3`; `docs/reports/CLEAN_ARCH_B01_RELEASE_GATE.md:15`; `docs/reports/CLEAN_ARCH_B01_RELEASE_GATE.md:55`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:46` |
| `docs/reports/evidence/API_PERFORMANCE_P01_BENCHMARK.json` | 4 | `docs/reports/API_PERFORMANCE_P01_BASELINE_BENCHMARK.md:3`; `docs/reports/API_PERFORMANCE_P01_BEFORE_AFTER.md:3`; `docs/reports/API_PERFORMANCE_P01_FULL_AUDIT.md:17`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:32` |
| `docs/reports/evidence/API_PERFORMANCE_P01_DB_AUDIT.json` | 4 | `docs/reports/API_PERFORMANCE_P01_CALL_GRAPH.md:116`; `docs/reports/API_PERFORMANCE_P01_FULL_AUDIT.md:24`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:34`; `scripts/api-performance-p01-db-audit.mjs:30` |
| `docs/reports/evidence/API_PERFORMANCE_P01_INVENTORY.json` | 4 | `docs/reports/API_PERFORMANCE_P01_CALL_GRAPH.md:69`; `docs/reports/API_PERFORMANCE_P01_FULL_AUDIT.md:16`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:35`; `scripts/api-performance-p01-inventory.mjs:105` |
| `docs/reports/evidence/API_PERFORMANCE_P01_JOURNEYS.json` | 4 | `docs/reports/API_PERFORMANCE_P01_BEFORE_AFTER.md:70`; `docs/reports/API_PERFORMANCE_P01_FULL_AUDIT.md:26`; `docs/reports/API_PERFORMANCE_P01_RELEASE_GATE.md:27`; `scripts/api-performance-p01-journeys.mjs:28` |
| `docs/reports/evidence/CLEAN_ARCH_B01_METRICS.json` | 4 | `docs/reports/CLEAN_ARCH_B01_BEFORE_AFTER_METRICS.md:7`; `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:25`; `scripts/clean-arch-metrics.mjs:65`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:81` |
| `docs/reports/evidence/EXCLUSIVE_TABLE_SESSION_I01_RUNTIME.json` | 4 | `docs/reports/EXCLUSIVE_TABLE_SESSION_I01_CODEX_IMPLEMENTATION_REPORT.md:11`; `docs/reports/EXCLUSIVE_TABLE_SESSION_I01_RACE_SECURITY_QA.md:3`; `docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_WORKTREE.json:23`; `tests/integration/exclusive-session/runtime.mjs:224` |
| `docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_RUNTIME.json` | 4 | `docs/reports/TET_QR_QUICK_EXCLUSIVE_I02_RACE_SECURITY_QA.md:3`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:14`; `docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_WORKTREE.json:193`; `tests/integration/exclusive-session/i02-runtime.mjs:312` |
| `docs/audits/SYSTEM_AUDIT_A01_SUPABASE_QUERY_REVIEW.md` | 3 | `docs/audits/SYSTEM_AUDIT_A01_CODEX_FULL_AUDIT_REPORT.md:20`; `docs/audits/SYSTEM_AUDIT_A01_CODEX_FULL_AUDIT_REPORT.md:99`; `docs/audits/SYSTEM_AUDIT_A01_REMEDIATION_PLAN.md:43` |
| `docs/contracts/API_CONTRACT_V1.md` | 3 | `README.md:76`; `docs/integration/P1_C03_PHASE2_READINESS.md:44`; `docs/integration/P3_C02_OWNER_QUEUE_HANDOFF.md:7` |
| `docs/contracts/P2_C02_MENU_ADDENDUM.md` | 3 | `docs/contracts/UI_DATA_HANDOFF.md:3`; `docs/integration/P2_C02_MENU_HANDOFF.md:93`; `docs/integration/P2_C02_REVIEW.md:9` |
| `docs/contracts/P6_ORDERING_ADMISSION.md` | 3 | `docs/contracts/API_CONTRACT_V1.md:507`; `docs/handoffs/P6_C02_CODEX_LOAD_RATE_LIMIT_ADMISSION_REPORT.md:122`; `docs/handoffs/P6_C02_CODEX_LOAD_RATE_LIMIT_ADMISSION_REPORT.md:57` |
| `docs/contracts/fixtures/cart-scenarios.json` | 3 | `docs/contracts/P2_C03_CART_ADDENDUM.md:38`; `docs/integration/P2_C03_CART_HANDOFF.md:132`; `tests/unit/cart/contract-fixtures.test.ts:2` |
| `docs/contracts/fixtures/menu-owner.json` | 3 | `docs/contracts/P2_C02_MENU_ADDENDUM.md:39`; `docs/integration/P2_C02_MENU_HANDOFF.md:65`; `docs/integration/P2_C05_CODEX_READINESS.md:86` |
| `docs/design/DESIGN_FOUNDATION.md` | 3 | `docs/design/COMPONENT_MAP.md:185`; `docs/design/COMPONENT_MAP.md:5`; `docs/design/P0_G02_REVIEW.md:18` |
| `docs/design/P0_G02_REVIEW.md` | 3 | `docs/design/P1_G01_REVIEW.md:159`; `docs/integration/P1_C01_HANDOFF.md:99`; `docs/integration/P1_C01_VERIFICATION.md:35` |
| `docs/design/VOICE_A01_SPEECH_UX_SPEC.md` | 3 | `docs/audits/VOICE_A01_CODEX_EVENT_TECHNICAL_AUDIT.md:260`; `docs/audits/VOICE_A01_GEMINI_NOTIFICATION_UX_AUDIT.md:211`; `docs/contracts/VOICE_NOTIFICATION_EVENT_PROPOSAL.md:146` |
| `docs/handoffs/P4_C01_CODEX_PAYMENT_HANDOFF.md` | 3 | `docs/audits/SYSTEM_AUDIT_A01_CODEX_FINDINGS.md:10`; `docs/audits/VOICE_A01_CODEX_EVENT_TECHNICAL_AUDIT.md:25`; `docs/handoffs/P4_C03_CODEX_PICKUP_HANDOFF.md:50` |
| `docs/handoffs/evidence/P4_C04_LOCAL_HTTP_TRACE.json` | 3 | `docs/handoffs/P4_C04_CODEX_TAKEAWAY_E2E_QA_REPORT.md:67`; `tests/integration/payments/http-smoke.mjs:153`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:2` |
| `docs/integration/P2_C01_QR_HANDOFF.md` | 3 | `docs/integration/P2_C01_REVIEW.md:21`; `docs/integration/P2_C01_REVIEW.md:67`; `docs/integration/P2_C05_CODEX_READINESS.md:86` |
| `docs/integration/P2_C02_MENU_HANDOFF.md` | 3 | `docs/contracts/UI_DATA_HANDOFF.md:3`; `docs/design/P2_G02_MENU_UI_HANDOFF.md:106`; `docs/integration/P2_C02_REVIEW.md:16` |
| `docs/integration/P3_C01_ORDER_FIFO_HANDOFF.md` | 3 | `docs/audits/VOICE_A01_CODEX_EVENT_TECHNICAL_AUDIT.md:25`; `docs/contracts/P3_C01_ORDER_ADDENDUM.md:15`; `docs/handoffs/P4_C03_CODEX_PICKUP_HANDOFF.md:50` |
| `docs/integration/VOICE_I02_FRONTEND_CONTRACT.md` | 3 | `docs/reports/VOICE_I02_CODEX_SMART_VOICE_IMPLEMENTATION_QA_REPORT.md:13`; `docs/reports/VOICE_I02_GEMINI_VOICE_UX_IMPLEMENTATION_QA_REPORT.md:136`; `docs/reports/VOICE_I02_GEMINI_VOICE_UX_IMPLEMENTATION_QA_REPORT.md:5` |
| `docs/reports/API_PERFORMANCE_P01_BASELINE_BENCHMARK.md` | 3 | `docs/reports/API_PERFORMANCE_P01_BEFORE_AFTER.md:3`; `docs/reports/API_PERFORMANCE_P01_IMPLEMENTATION.md:53`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:24` |
| `docs/reports/API_PERFORMANCE_P01_FULL_AUDIT.md` | 3 | `docs/reports/API_PERFORMANCE_P01_ACCEPTANCE_CHECKLIST.md:6`; `docs/reports/API_PERFORMANCE_P01_RELEASE_GATE.md:3`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:27` |
| `docs/reports/API_PERFORMANCE_P01_QA_MATRIX.md` | 3 | `docs/reports/API_PERFORMANCE_P01_FULL_AUDIT.md:18`; `docs/reports/API_PERFORMANCE_P01_RELEASE_GATE.md:3`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:30` |
| `docs/reports/CLEAN_ARCH_B01_BEFORE_AFTER_METRICS.md` | 3 | `docs/reports/CLEAN_ARCH_B01_IMPLEMENTATION_REPORT.md:39`; `docs/reports/CLEAN_ARCH_B01_RELEASE_GATE.md:54`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:43` |
| `docs/reports/CLEAN_ARCH_B01_FULL_SOURCE_AUDIT.md` | 3 | `docs/reports/CLEAN_ARCH_B01_REFACTOR_PLAN.md:27`; `docs/reports/CLEAN_ARCH_B01_RELEASE_GATE.md:51`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:44` |
| `docs/reports/CLEAN_ARCH_B01_IMPLEMENTATION_REPORT.md` | 3 | `docs/reports/CLEAN_ARCH_B01_REFACTOR_PLAN.md:27`; `docs/reports/CLEAN_ARCH_B01_RELEASE_GATE.md:53`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:45` |
| `docs/reports/CLEAN_ARCH_B01_RELEASE_GATE.md` | 3 | `docs/reports/CLEAN_ARCH_B01_IMPLEMENTATION_REPORT.md:200`; `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:82`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:48` |
| `docs/reports/HYBRID_TAKEAWAY_CASH_H01_AUDIT.md` | 3 | `docs/reports/HYBRID_TAKEAWAY_CASH_H01_DESIGN.md:3`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_final-audit_2026-10-30T02-39-04-409Z.json:28`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_final-audit_2026-10-30T02-39-36-869Z.json:28` |
| `docs/reports/HYBRID_TAKEAWAY_CASH_H01_DESIGN.md` | 3 | `docs/reports/HYBRID_TAKEAWAY_CASH_H01_IMPLEMENTATION.md:3`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_final-audit_2026-10-30T02-39-04-409Z.json:32`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_final-audit_2026-10-30T02-39-36-869Z.json:32` |
| `docs/reports/HYBRID_TAKEAWAY_CASH_H01_QA_MATRIX.md` | 3 | `docs/reports/HYBRID_TAKEAWAY_CASH_H01_IMPLEMENTATION.md:3`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_final-audit_2026-10-30T02-39-04-409Z.json:40`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_final-audit_2026-10-30T02-39-36-869Z.json:40` |
| `docs/reports/evidence/CLEAN_ARCH_B01_CHANGE_MANIFEST.json` | 3 | `docs/reports/CLEAN_ARCH_B01_IMPLEMENTATION_REPORT.md:149`; `docs/reports/CLEAN_ARCH_B01_IMPLEMENTATION_REPORT.md:5`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:67` |
| `docs/reports/evidence/CLEAN_ARCH_B01_OWNER_BROWSER.json` | 3 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:39`; `tests/integration/exclusive-session/clean-code-a02-owner-ui-browser.mjs:244`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:82` |
| `docs/reports/evidence/CLEAN_ARCH_B01_REPORT_MOBILE.png` | 3 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:82`; `tests/integration/exclusive-session/clean-code-a02-owner-ui-browser.mjs:205`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:101` |
| `docs/reports/evidence/CLEAN_ARCH_B01_SETTINGS_MOBILE.png` | 3 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:82`; `tests/integration/exclusive-session/clean-code-a02-owner-ui-browser.mjs:214`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:102` |
| `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_browser_2026-10-30T02-31-22-974Z.json` | 3 | `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_browser-final_2026-10-30T02-31-21-012Z.json:13`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_final-audit_2026-10-30T02-39-04-409Z.json:104`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_final-audit_2026-10-30T02-39-36-869Z.json:104` |
| `docs/reports/evidence/OWNER_TAKEAWAY_QUICK_PIN_FIX01_BROWSER.json` | 3 | `docs/reports/OWNER_TAKEAWAY_QUICK_PIN_FIX01_QA.md:23`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:9`; `tests/integration/payments/quick-pin-browser.mjs:184` |
| `docs/reports/evidence/P5_HF01_LOCAL_HTTP.json` | 3 | `docs/reports/P5_HF01_CODEX_CLOSED_SESSION_RECEIPT_REPORT.md:56`; `docs/reports/P5_HF01_CODEX_CLOSED_SESSION_RECEIPT_REPORT.md:91`; `tests/integration/billing/http-smoke.mjs:165` |
| `docs/reports/evidence/REALTIME_I01_LOCAL_PRIVATE_BROADCAST.json` | 3 | `docs/reports/REALTIME_I01_CODEX_IMPLEMENTATION_QA_REPORT.md:28`; `tests/integration/realtime/private-broadcast.mjs:131`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:7` |
| `docs/reports/evidence/SYSTEM_FIX_02_QUERY_BENCHMARK.json` | 3 | `docs/reports/SYSTEM_ACCEPTANCE_A02_PERFORMANCE_AND_REALTIME_RESULTS.md:5`; `docs/reports/SYSTEM_FIX_02_CODEX_IMPLEMENTATION_REPORT.md:20`; `docs/reports/SYSTEM_FIX_02_SUPABASE_BEFORE_AFTER_BENCHMARK.md:15` |
| `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_BROAD_INTEGRATION_FINAL.log` | 3 | `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_QA_MATRIX.md:20`; `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_JOINT_RELEASE_GATE.md:27`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:111` |
| `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_DAILY_REVENUE_BASELINE.log` | 3 | `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_QA_MATRIX.md:8`; `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_ROOT_CAUSE.md:20`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:114` |
| `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_DAILY_REVENUE_SHUFFLE.log` | 3 | `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_QA_MATRIX.md:11`; `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_ROOT_CAUSE.md:20`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:115` |
| `docs/reports/evidence/TAKEAWAY_PAYMENT_RENEWAL_BROWSER.json` | 3 | `docs/reports/TAKEAWAY_PAYMENT_RENEWAL_AUDIT.md:28`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:13`; `tests/integration/payments/renewal-browser.mjs:151` |
| `docs/DEPLOY_NGINX_EXISTING_VPS.md` | 2 | `docs/reports/NGINX_EXISTING_VPS_INTEGRATION_REPORT.md:11`; `docs/reports/NGINX_EXISTING_VPS_INTEGRATION_REPORT.md:34` |
| `docs/audits/SYSTEM_AUDIT_A01_CODEX_FINDINGS.md` | 2 | `docs/audits/SYSTEM_AUDIT_A01_CODEX_FULL_AUDIT_REPORT.md:16`; `docs/audits/SYSTEM_AUDIT_A01_CODEX_FULL_AUDIT_REPORT.md:99` |
| `docs/contracts/OWNER_HF01_CONTRACT.md` | 2 | `README.md:77`; `docs/reports/OWNER_HF01_CODEX_REPORT.md:36` |
| `docs/contracts/P2_C03_CART_ADDENDUM.md` | 2 | `docs/integration/P2_C03_CART_HANDOFF.md:132`; `docs/integration/P2_C03_CART_HANDOFF.md:63` |
| `docs/contracts/SECURITY_AND_CONCURRENCY.md` | 2 | `docs/contracts/API_CONTRACT_V1.md:17`; `docs/integration/P1_C03_PHASE2_READINESS.md:44` |
| `docs/design/UX_STATE_MATRIX.md` | 2 | `docs/design/COMPONENT_MAP.md:64`; `docs/design/P0_G02_REVIEW.md:23` |
| `docs/design/WIREFRAMES.md` | 2 | `docs/design/DESIGN_FOUNDATION.md:230`; `docs/design/P0_G02_REVIEW.md:19` |
| `docs/handoffs/evidence/P6_C02_CORRECTNESS.json` | 2 | `docs/handoffs/P6_C02_CODEX_LOAD_RATE_LIMIT_ADMISSION_REPORT.md:23`; `tests/integration/capacity.test.ts:172` |
| `docs/integration/P1_C02_DB_NOTES.md` | 2 | `docs/integration/P1_C02_AUTH_HANDOFF.md:75`; `docs/integration/P1_C02_REVIEW.md:84` |
| `docs/integration/P2_C04_CONTRACT_CHANGE_REQUEST.md` | 2 | `docs/integration/P2_C04_TABLE_QR_HANDOFF.md:3`; `docs/integration/P2_C05_CODEX_READINESS.md:70` |
| `docs/integration/P2_C04_RESOLVER_MIGRATION_AUDIT.md` | 2 | `docs/integration/P2_C04_MIGRATION_PREFLIGHT.md:3`; `docs/integration/P2_C05_CODEX_READINESS.md:155` |
| `docs/integration/P2_C05_CODEX_READINESS.md` | 2 | `docs/integration/P2_C04_RESOLVER_MIGRATION_AUDIT.md:23`; `docs/integration/P2_C05_PHASE3_HANDOFF.md:3` |
| `docs/integration/QR_REQUEST_LOOP_AUDIT.md` | 2 | `docs/integration/P2_C03_CART_HANDOFF.md:5`; `docs/integration/P2_C04_REVIEW.md:25` |
| `docs/reports/API_PERFORMANCE_P01_CALL_GRAPH.md` | 2 | `docs/reports/API_PERFORMANCE_P01_FULL_AUDIT.md:22`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:26` |
| `docs/reports/API_PERFORMANCE_P01_IMPLEMENTATION.md` | 2 | `docs/reports/API_PERFORMANCE_P01_QA_MATRIX.md:32`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:28` |
| `docs/reports/API_PERFORMANCE_P01_OPTIMIZATION_PLAN.md` | 2 | `docs/reports/API_PERFORMANCE_P01_RELEASE_GATE.md:31`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:29` |
| `docs/reports/CLEAN_ARCH_B01_REFACTOR_PLAN.md` | 2 | `docs/reports/CLEAN_ARCH_B01_RELEASE_GATE.md:52`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:47` |
| `docs/reports/HYBRID_TAKEAWAY_CASH_H01_IMPLEMENTATION.md` | 2 | `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_final-audit_2026-10-30T02-39-04-409Z.json:36`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_final-audit_2026-10-30T02-39-36-869Z.json:36` |
| `docs/reports/HYBRID_TAKEAWAY_CASH_H01_RELEASE_GATE.md` | 2 | `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_final-audit_2026-10-30T02-39-04-409Z.json:44`; `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_final-audit_2026-10-30T02-39-36-869Z.json:44` |
| `docs/reports/P5_HF01_CODEX_CLOSED_SESSION_RECEIPT_REPORT.md` | 2 | `docs/contracts/P5_CLOSED_SESSION_RECEIPTS.md:46`; `docs/reports/P5_HF01_GEMINI_PAID_RECEIPT_THANKYOU_UI_REPORT.md:130` |
| `docs/reports/REALTIME_QA01_CODEX_ACCEPTANCE_REPORT.md` | 2 | `docs/reports/REALTIME_QA01_GEMINI_BROWSER_UX_ACCEPTANCE_REPORT.md:4`; `docs/reports/VOICE_I02_CODEX_SMART_VOICE_IMPLEMENTATION_QA_REPORT.md:38` |
| `docs/reports/REALTIME_QA01_GEMINI_BROWSER_UX_ACCEPTANCE_REPORT.md` | 2 | `docs/reports/REALTIME_QA01_CODEX_ACCEPTANCE_REPORT.md:11`; `docs/reports/REALTIME_QA01_CODEX_ACCEPTANCE_REPORT.md:148` |
| `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_QA_MATRIX.md` | 2 | `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_IMPLEMENTATION.md:28`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:58` |
| `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_ROOT_CAUSE.md` | 2 | `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_IMPLEMENTATION.md:26`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:59` |
| `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_JOINT_RELEASE_GATE.md` | 2 | `docs/reports/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_IMPLEMENTATION.md:30`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:63` |
| `docs/reports/evidence/API_PERFORMANCE_P01_BROWSER.json` | 2 | `docs/reports/API_PERFORMANCE_P01_FULL_AUDIT.md:19`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:33` |
| `docs/reports/evidence/API_PERFORMANCE_P01_FINAL_VERIFICATION.json` | 2 | `docs/reports/API_PERFORMANCE_P01_QA_MATRIX.md:3`; `docs/reports/API_PERFORMANCE_P01_RELEASE_GATE.md:23` |
| `docs/reports/evidence/API_PERFORMANCE_P01_SERVER_LOG.json` | 2 | `docs/reports/API_PERFORMANCE_P01_FULL_AUDIT.md:21`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:40` |
| `docs/reports/evidence/API_PERFORMANCE_P01_SOURCE.json` | 2 | `docs/reports/API_PERFORMANCE_P01_FULL_AUDIT.md:20`; `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:41` |
| `docs/reports/evidence/CLEAN_ARCH_B01_AUTH.log` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:21`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:64` |
| `docs/reports/evidence/CLEAN_ARCH_B01_BUILD_FINAL.log` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:19`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:66` |
| `docs/reports/evidence/CLEAN_ARCH_B01_DB.log` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:37`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:68` |
| `docs/reports/evidence/CLEAN_ARCH_B01_FINAL_VERIFICATION.json` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:26`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:71` |
| `docs/reports/evidence/CLEAN_ARCH_B01_HOOKS.log` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:23`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:74` |
| `docs/reports/evidence/CLEAN_ARCH_B01_INTEGRATION.log` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:36`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:75` |
| `docs/reports/evidence/CLEAN_ARCH_B01_LIFECYCLE_BROWSER_FINAL.log` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:40`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:77` |
| `docs/reports/evidence/CLEAN_ARCH_B01_LINT_FINAL.log` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:18`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:79` |
| `docs/reports/evidence/CLEAN_ARCH_B01_OWNER_BROWSER_FINAL.log` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:39`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:83` |
| `docs/reports/evidence/CLEAN_ARCH_B01_PAYMENT_HTTP.log` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:38`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:85` |
| `docs/reports/evidence/CLEAN_ARCH_B01_PRIVATE_BROADCAST.log` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:42`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:87` |
| `docs/reports/evidence/CLEAN_ARCH_B01_QR_QUICK_BROWSER.log` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:41`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:89` |
| `docs/reports/evidence/CLEAN_ARCH_B01_REALTIME_BROWSER.log` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:65`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:90` |
| `docs/reports/evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_BASELINE.json` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:65`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:91` |
| `docs/reports/evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_FINAL.log` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:43`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:92` |
| `docs/reports/evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_PRECLAIM_FIXTURE.json` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:69`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:93` |
| `docs/reports/evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_RECEIPT_FIXTURE.json` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:66`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:95` |
| `docs/reports/evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_RECEIPT_FIXTURE.log` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:66`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:96` |
| `docs/reports/evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_TRANSIENT_WS.json` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:67`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:97` |
| `docs/reports/evidence/CLEAN_ARCH_B01_REALTIME_BROWSER_WS_REPEAT.json` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:67`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:99` |
| `docs/reports/evidence/CLEAN_ARCH_B01_TYPECHECK.log` | 2 | `docs/reports/CLEAN_ARCH_B01_QA_MATRIX.md:17`; `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:104` |

## Orphan candidates

No verified inbound match is only a repository-scan result. It is not evidence that a file is unused; external links, operational bookmarks and human workflows remain possible.

- `docs/audits/SYSTEM_AUDIT_A01_CODEX_FULL_AUDIT_REPORT.md` — KEEP_ACTIVE / MEDIUM
- `docs/contracts/OPEN_QUESTIONS.md` — KEEP_ACTIVE / HIGH
- `docs/contracts/P3_C01_ORDER_ADDENDUM.md` — KEEP_ACTIVE / HIGH
- `docs/deployment/DOCKER_PRODUCTION.md` — KEEP_ACTIVE / HIGH
- `docs/design/P1_G01_REVIEW.md` — KEEP_ACTIVE / MEDIUM
- `docs/handoffs/I02_FIX01_BACKEND_FRONTEND_HANDOFF.md` — KEEP_HISTORY / MEDIUM
- `docs/handoffs/P4_C01_CODEX_PAYMENT_SECURITY_REVIEW.md` — KEEP_HISTORY / HIGH
- `docs/handoffs/P5_C01_CODEX_DINEIN_SESSION_SETTLEMENT_REPORT.md` — KEEP_HISTORY / MEDIUM
- `docs/handoffs/P6_C02_CODEX_LOAD_RATE_LIMIT_ADMISSION_REPORT.md` — KEEP_HISTORY / MEDIUM
- `docs/handoffs/R01_DAILY_REVENUE_CODEX_CONTRACT.md` — KEEP_HISTORY / MEDIUM
- `docs/handoffs/evidence/P5_C02_LOCAL_HTTP.json` — KEEP_HISTORY / HIGH
- `docs/integration/OWNER_STARTUP_BOOTSTRAP.md` — REVIEW_REQUIRED / HIGH
- `docs/integration/OWNER_TABLE_OCCUPANCY_AUDIT.md` — KEEP_ACTIVE / MEDIUM
- `docs/integration/P1_C01_HANDOFF.md` — KEEP_ACTIVE / MEDIUM
- `docs/integration/P2_C01_SESSION_FIX.md` — KEEP_ACTIVE / MEDIUM
- `docs/integration/P2_C04_TAKEAWAY_500_AUDIT.md` — KEEP_ACTIVE / MEDIUM
- `docs/integration/P2_HF01_CODEX_PIN_HANDOFF.md` — KEEP_ACTIVE / MEDIUM
- `docs/integration/P3_C02_OWNER_QUEUE_HANDOFF.md` — KEEP_ACTIVE / MEDIUM
- `docs/integration/P3_C03_CODEX_E2E_HANDOFF.md` — KEEP_ACTIVE / MEDIUM
- `docs/reports/API_PERFORMANCE_P01_ACCEPTANCE_CHECKLIST.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/EXCLUSIVE_TABLE_SESSION_I01_CODEX_IMPLEMENTATION_REPORT.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/EXCLUSIVE_TABLE_SESSION_I01_MIGRATION_ROLLBACK_RUNBOOK.md` — KEEP_HISTORY / HIGH
- `docs/reports/EXCLUSIVE_TABLE_SESSION_I01_RACE_SECURITY_QA.md` — KEEP_HISTORY / HIGH
- `docs/reports/I02_FIX01_CODEX_IMPLEMENTATION_REPORT.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/I02_FIX01_CODEX_RELEASE_GATE.md` — KEEP_HISTORY / HIGH
- `docs/reports/I02_FIX01_CODEX_ROOT_CAUSE_MATRIX.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/I02_FIX01_CODEX_TEST_EVIDENCE.md` — KEEP_HISTORY / HIGH
- `docs/reports/I02_FIX01_GEMINI_RELEASE_GATE.md` — KEEP_HISTORY / HIGH
- `docs/reports/NGINX_EXISTING_VPS_INTEGRATION_REPORT.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/OWNER_TAKEAWAY_QUICK_PIN_FIX01_AUDIT.md` — KEEP_HISTORY / HIGH
- `docs/reports/OWNER_TAKEAWAY_QUICK_PIN_FIX01_IMPLEMENTATION.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/OWNER_TAKEAWAY_QUICK_PIN_FIX01_QA.md` — KEEP_HISTORY / HIGH
- `docs/reports/OWNER_TAKEAWAY_QUICK_PIN_FIX01_RELEASE_GATE.md` — KEEP_HISTORY / HIGH
- `docs/reports/P4_HF02_CODEX_PICKUP_CODE_ORDER_NOT_FOUND_REPORT.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/R01_DAILY_REVENUE_CODEX_IMPLEMENTATION.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/R01_DAILY_REVENUE_RELEASE_GATE.md` — KEEP_HISTORY / HIGH
- `docs/reports/REALTIME_I01_CODEX_IMPLEMENTATION_QA_REPORT.md` — KEEP_HISTORY / HIGH
- `docs/reports/SYSTEM_ACCEPTANCE_A02_GEMINI_BROWSER_UX_REPORT.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/SYSTEM_ACCEPTANCE_A02_GEMINI_REALTIME_VOICE_QA.md` — KEEP_HISTORY / HIGH
- `docs/reports/SYSTEM_ACCEPTANCE_A02_GEMINI_UI_FIX_HANDOFF.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/SYSTEM_ACCEPTANCE_A02_PERFORMANCE_AND_REALTIME_RESULTS.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/SYSTEM_ACCEPTANCE_A02_PRODUCTION_GO_NO_GO.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/SYSTEM_ACCEPTANCE_A02_SECURITY_AND_PAYMENT_GATE.md` — KEEP_HISTORY / HIGH
- `docs/reports/SYSTEM_ACCEPTANCE_A02_TEST_EVIDENCE_MATRIX.md` — KEEP_HISTORY / HIGH
- `docs/reports/SYSTEM_FIX_01_CODEX_IMPLEMENTATION_REPORT.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/SYSTEM_FIX_01_ENVIRONMENT_AND_SCHEDULER_RUNBOOK.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/SYSTEM_FIX_01_REGRESSION_AND_RELEASE_GATE.md` — KEEP_HISTORY / HIGH
- `docs/reports/SYSTEM_FIX_01_TENANT_SECURITY_QA.md` — KEEP_HISTORY / HIGH
- `docs/reports/SYSTEM_FIX_02_CODEX_IMPLEMENTATION_REPORT.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/SYSTEM_FIX_02_REGRESSION_RELEASE_GATE.md` — KEEP_HISTORY / HIGH
- `docs/reports/SYSTEM_FIX_02_SQL_MIGRATION_AND_ROLLBACK_PLAN.md` — KEEP_HISTORY / HIGH
- `docs/reports/SYSTEM_FIX_02_SUPABASE_BEFORE_AFTER_BENCHMARK.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/SYSTEM_FIX_03_CODEX_IMPLEMENTATION_REPORT.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/SYSTEM_FIX_03_OBSERVABILITY_AND_INCIDENT_RUNBOOK.md` — KEEP_HISTORY / MEDIUM
- `docs/reports/SYSTEM_FIX_03_REGRESSION_AND_RELEASE_GATE.md` — KEEP_HISTORY / HIGH
- `docs/reports/SYSTEM_FIX_03_SECURITY_HEADERS_CSP_ROLLOUT.md` — KEEP_HISTORY / HIGH
- `docs/reports/TAKEAWAY_PAYMENT_RENEWAL_AUDIT.md` — KEEP_HISTORY / HIGH
- `docs/reports/VOICE_I02_CODEX_SMART_VOICE_IMPLEMENTATION_QA_REPORT.md` — KEEP_HISTORY / HIGH
- `docs/reports/VOICE_I02_GEMINI_VOICE_UX_IMPLEMENTATION_QA_REPORT.md` — KEEP_HISTORY / HIGH
- `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json` — KEEP_HISTORY / HIGH
- `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_final-audit_2026-10-30T02-39-36-869Z.json` — REVIEW_REQUIRED / HIGH
- `docs/reports/evidence/I02_FIX01_PAYMENT_DIAGNOSIS.json` — KEEP_HISTORY / HIGH
- `docs/reports/evidence/I02_FIX01_REALTIME_DIAGNOSIS.json` — KEEP_HISTORY / HIGH
- `docs/reports/evidence/I02_FIX01_REALTIME_WITHOUT_SCHEDULER.json` — KEEP_HISTORY / HIGH
- `docs/reports/evidence/I02_FIX01_REALTIME_WITH_SCHEDULER.json` — KEEP_HISTORY / HIGH
- `docs/reports/evidence/I02_FIX01_billing_queue_final.json` — KEEP_HISTORY / HIGH
- `docs/reports/evidence/I02_FIX01_orders_pin_final.json` — KEEP_HISTORY / HIGH
- `docs/reports/evidence/I02_FIX01_storage_runs.json` — KEEP_HISTORY / HIGH
- `docs/reports/evidence/R01_daily_revenue_all_final.json` — KEEP_HISTORY / HIGH
- `docs/reports/evidence/R01_daily_revenue_ui.json` — KEEP_HISTORY / HIGH
- `docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_WORKTREE.json` — KEEP_HISTORY / HIGH

## Broken local Markdown links

- `docs/audits/VOICE_A01_GEMINI_NOTIFICATION_UX_AUDIT.md:52` → `file:///e:/Project/QR-Ordering-PV/src/components/owner/settings/OwnerSettingsView.tsx`; resolved candidate `src/components/owner/settings/OwnerSettingsView.tsx` does not exist in this checkout.
- `docs/audits/VOICE_A01_GEMINI_NOTIFICATION_UX_AUDIT.md:168` → `file:///e:/Project/QR-Ordering-PV/src/components/owner/settings/OwnerSettingsView.tsx`; resolved candidate `src/components/owner/settings/OwnerSettingsView.tsx` does not exist in this checkout.
- `docs/design/VOICE_A01_SPEECH_UX_SPEC.md:30` → `file:///e:/Project/QR-Ordering-PV/src/components/owner/settings/OwnerSettingsView.tsx`; resolved candidate `src/components/owner/settings/OwnerSettingsView.tsx` does not exist in this checkout.

## Raw missing artifact references

These are raw strings in evidence or snapshot files, not necessarily Markdown dependencies. Verify retention/reproducibility before any cleanup.
- `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:38` → `docs/reports/evidence/API_PERFORMANCE_P01_RUNTIME_ATTEMPT_HTTP.json`
- `docs/reports/evidence/API_PERFORMANCE_P01_SCOPE.json:39` → `docs/reports/evidence/API_PERFORMANCE_P01_RUNTIME_ATTEMPT_RATE_LIMIT.json`
- `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:65` → `docs/reports/evidence/CLEAN_ARCH_B01_BUILD.log`
- `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:69` → `docs/reports/evidence/CLEAN_ARCH_B01_DIFF_CHECK.log`
- `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:72` → `docs/reports/evidence/CLEAN_ARCH_B01_GIT_DIFF_STAT.txt`
- `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:73` → `docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt`
- `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:76` → `docs/reports/evidence/CLEAN_ARCH_B01_LIFECYCLE_BROWSER.log`
- `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:78` → `docs/reports/evidence/CLEAN_ARCH_B01_LINT.log`
- `tmp/docs-cleanup-2026-10-29/docs/reports/evidence/CLEAN_ARCH_B01_GIT_STATUS.txt:107` → `docs/reports/evidence/CLEAN_ARCH_B01_UNIT.log`

## Exact duplicates (review only)

- `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX01_BROWSER_E2E.json` · `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_BROWSER_E2E.json` — byte-identical; retain both until the FIX01/FIX02 evidence chain and retention policy are manually confirmed.

## Near duplicates (review only)

No bounded high-confidence near-duplicate pairs were found. Filename similarity or shared phase language was not treated as proof of duplication.

## Scan limitations

- All 852 readable text sources were scanned, including 35 UTF-16 evidence/log files. Binary/non-text files were metadata/hash-only where applicable.
- 67 local absolute/file links and 8 external URLs were enumerated; external destinations were not fetched.
- No file was moved or deleted.
