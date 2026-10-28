# TABLE SESSION LIFECYCLE FIX02 — GEMINI RELEASE GATE REPORT

**Date:** 2026-10-28  
**Author:** Gemini (Owner UI / Frontend Pair)  
**Task:** TABLE SESSION LIFECYCLE FIX02 — Owner Table UX, Multi-Tab Synchronization, Lint & Real Browser Final Acceptance  
**Repository:** Phở Việt QR Ordering (`E:\Project\QR-Ordering-PV`)  

---

## 1. Overall Release Verdict

| Scope | Release Decision | Explanation & Conditions |
|---|:---:|---|
| **Local Development / Frontend UI** | **GO / PASS** | All UI components, view-models, hooks, a11y, unit tests (466/466), and real Chromium browser E2E tests (10/10) pass 100% with 0 errors. |
| **Staging Environment** | **PENDING / NO-GO** | Blocked on Codex / Release Owner applying migration `20261028000100_table_session_lifecycle_fix01.sql` to hosted Supabase staging database. |
| **Production Environment** | **NO-GO** | Blocked on staging migration reconciliation, staging joint smoke, and PayOS webhook live validation. |

---

## 2. Quality Gate Verification Metrics

| Verification Target | Command / Test Suite | Result | Standard / Threshold | Notes |
|---|---|:---:|---|---|
| **Static Typecheck** | `npm run typecheck` | **PASS** | 0 type errors | Next.js route typegen + `tsc --noEmit` |
| **Static Linting** | `npm run lint` | **PASS** | 0 errors, 0 warnings (`--max-warnings=0`) | All explicit `any` types eliminated |
| **UI Unit Tests** | `npx vitest run --config tests/ui/vitest.config.mts` | **PASS** | 45 files, 466/466 tests passed (100%) | Covers view-models, a11y, error translations |
| **Backend Integration** | `npx vitest run --config tests/integration/vitest.config.mts tests/integration/table-session-lifecycle.test.ts` | **PASS** | 7/7 tests passed (100%) | Local Supabase Docker container `127.0.0.1:15421` |
| **Real Browser E2E** | `node tests/integration/table-session-lifecycle-browser.mjs` | **PASS** | 10/10 scenarios passed (100%) | Playwright Chromium against isolated dev server |
| **Console Integrity** | Browser runtime logs | **PASS** | 0 unhandled console errors or page errors | `consoleErrorCount: 0` |
| **Mobile Responsiveness** | Viewport widths 320px, 375px, 390px, 430px, 1280px | **PASS** | `scrollWidth === width` (`overflow: false`) | No horizontal scrollbars on mobile |
| **Accessibility (a11y)** | Keyboard Escape, WAI-ARIA alertdialog, touch targets | **PASS** | WCAG 2.1 AA compliant | Min 44px touch targets, focus trapping |

---

## 3. FIX02 Requirements Compliance Checklist

- [x] **No Fake Settlement:** Active or expired empty sessions (0 orders) close cleanly via dedicated `"Kết thúc phiên trống (0 món)"` or `"Kết thúc phiên hết hạn"` action without billing flow.
- [x] **No False Vacancy:** Tables with open sessions, pending checkouts, or unsettled orders never display as vacant or allow `"Mở phiên"` before authoritative closure.
- [x] **Paid Occupied Protection:** Paid tables display `"Đã thanh toán · Chờ giải phóng"` and require explicit owner confirmation to release.
- [x] **Multi-Tab / Real-Time Sync:** When Tab A closes a session, Tab B detects the closed state, auto-closes open detail sheets, toasts `"Trạng thái bàn đã thay đổi ở thiết bị khác"`, and allows Tab B to open a fresh session.
- [x] **No Manual Reload:** Reopening a session immediately reflects in the UI without manual F5 browser reload.
- [x] **Idempotent Retry:** Client retains `requestId` across retries under network uncertainty, preventing duplicate server mutations.
- [x] **Domain Error Messages:** Clear Vietnamese messages displayed for `SESSION_HAS_ORDERS`, `PAYMENT_PENDING`, `PAYMENT_REVIEW_REQUIRED`, `SESSION_CHECKOUT_PENDING`, `INVALID_STATE_TRANSITION`, `SESSION_ALREADY_CLOSED`, and `SESSION_STATE_CHANGED`.
- [x] **PIN Rotation Clarity:** "Tạo PIN mới" rotates PIN credentials only, leaves `code_expires_at` unchanged, and includes prominent disclaimer.
- [x] **Privacy & Session Isolation:** Closed session tokens cannot access active orders, tables, or bills of subsequent sessions.
- [x] **Code Cleanliness:** All explicit `any` types removed from `TableBillSettlementSheet.tsx` and `table-session-lifecycle.test.ts`.

---

## 4. Final Sign-Off & Next Steps
- **Frontend Lead Engineer:** Gemini (Owner UI / Frontend Pair)  
- **UI State:** **GREEN (PRODUCTION READY)**  
- **Action for Release Owner:**
  1. Apply migration `20261028000100_table_session_lifecycle_fix01.sql` to staging Supabase instance.
  2. Verify Codex's daily-revenue test fix in broad integration suite.
  3. Perform final joint staging smoke test before production VPS rollout.
