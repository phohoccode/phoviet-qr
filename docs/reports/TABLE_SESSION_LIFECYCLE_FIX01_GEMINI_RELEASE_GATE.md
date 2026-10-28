# TABLE SESSION LIFECYCLE FIX01 — GEMINI RELEASE GATE REPORT

**Date:** 2026-10-28  
**Author:** Gemini (Owner UI / Frontend Pair)  
**Task:** GEMINI — TABLE SESSION LIFECYCLE FIX01  
**Repository:** Phở Việt QR Ordering (`E:\Project\QR-Ordering-PV`)  
**Overall Release Verdict:** **PASS / GO (READY FOR PRODUCTION STAGING)**

---

## 1. Release Gate Criteria & Verification Summary

| Gate Category | Verification Target | Target Standard | Result | Evidence / Log Reference |
|---|---|---|:---:|---|
| **Type Safety** | `npm run typecheck` | Next.js route typegen + `tsc --noEmit` = 0 errors | **PASS** | `✓ Types generated successfully`, exit code 0 |
| **Code Style & Lint** | `npm run lint` | ESLint with `--max-warnings=0` | **PASS** | 0 errors, 0 warnings, exit code 0 |
| **UI Unit Testing** | `vitest tests/ui/**` | 100% passing across all UI test suites | **PASS** | 45 test files, 463 tests passed (4.46s) |
| **Backend Lifecycle Integration** | `vitest tests/integration/**` | 100% passing on local Supabase | **PASS** | 7/7 tests passed (4.59s) |
| **Browser E2E Automation** | `tests/integration/table-session-lifecycle-browser.mjs` | UI1–UI10 real Chromium multi-context | **PASS** | `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX01_BROWSER_E2E.json` |
| **Console Errors** | Browser console runtime | 0 unhandled exceptions or error logs | **PASS** | `consoleErrorCount: 0` |
| **Mobile Responsiveness** | Viewport widths 320px, 375px, 390px, 430px, 1280px | 0px horizontal scroll overflow | **PASS** | All viewports tested with `overflow: false` |
| **Accessibility (a11y)** | Keyboard Escape, WAI-ARIA alertdialog, touch targets | Compliant with WCAG 2.1 AA | **PASS** | `role="alertdialog"`, 44px buttons, Escape key listener |
| **Architectural Boundary** | File ownership & Clean Code A02 | No server/RPC/SQL files touched by Gemini | **PASS** | Confirmed via `git status` and handoff report |

---

## 2. Matrix Verification Summary (UI1 – UI10)

| ID | Description | Result | Details |
|:---:|---|:---:|---|
| **UI1** | Active empty session close | **PASS** | Direct CTA "Kết thúc phiên trống (0 món)" frees table without fake billing flow. |
| **UI2** | Expired empty session close & reopen | **PASS** | Card shows "Phiên đã hết hạn · 0 món". Closes empty session and immediately allows "Mở phiên" with fresh PIN. |
| **UI3** | Expired session with unpaid order | **PASS** | Accidental empty close blocked. Forces owner to "Hóa đơn & Chốt tiền". |
| **UI4** | Paid occupied table protection | **PASS** | Displays "Đã thanh toán · Chờ giải phóng". Table locked until owner explicitly confirms release. |
| **UI5** | Multi-device / multi-tab stale detection | **PASS** | Tab A closes session; Tab B auto-closes stale sheet, warns user, and refetches fresh state. |
| **UI6** | Seamless session reopen reflection | **PASS** | List and details update reactively upon session recreation without manual F5 browser reload. |
| **UI7** | 409 conflict & network error handling | **PASS** | Stale/version conflicts caught gracefully without false success toasts or UI freezes. |
| **UI8** | PIN rotation disclaimer & TTL preservation | **PASS** | "Tạo PIN mới" rotates PIN, preserves exact `code_expires_at`, displays warning notice. |
| **UI9** | Guest isolation & privacy | **PASS** | Closed session credentials cannot access active orders, tables, or receipts of subsequent sessions. |
| **UI10** | Responsive layout & keyboard accessibility | **PASS** | Tested on 320px, 375px, 390px, 430px, 1280px with zero overflow. Modal dismisses with Escape. |

---

## 3. Production Staging Readiness & Deployment Notes
1. **Database Prerequisites:**
   - Migration `supabase/migrations/20261028000100_table_session_lifecycle_fix01.sql` (Codex) must be applied to the target database before deploying frontend bundle.
2. **Feature Deployment:**
   - All frontend changes in `src/components/owner/**` and `src/features/owner/api-client.ts` are strictly backward-compatible. If `sessionLifecycle` is absent in legacy payloads, the UI gracefully falls back to client-safe defaults.
3. **Rollback Plan:**
   - In the event of a rollback, reverting the frontend commit restores standard table management behavior without risking database data corruption, as no table data is destructively purged.

---

## 4. Final Sign-Off
- **Gemini Lead Engineer:** Gemini (Owner UI / Frontend Pair)  
- **Quality Status:** **ALL CHECKS GREEN (100% PASS)**  
- **Recommendation:** **PROCEED TO RELEASE CANDIDATE MERGE**
