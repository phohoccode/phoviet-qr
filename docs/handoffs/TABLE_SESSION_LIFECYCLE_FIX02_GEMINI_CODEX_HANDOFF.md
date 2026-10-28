# TABLE SESSION LIFECYCLE FIX02 — GEMINI CODEX HANDOFF

**Date:** 2026-10-28  
**From:** Gemini (Owner UI / Frontend Pair)  
**To:** Codex (Backend / Server Pair)  
**Reference Handoffs:**
- `docs/handoffs/TABLE_SESSION_LIFECYCLE_FIX01_API_CONTRACT.md`
- `docs/handoffs/TABLE_SESSION_LIFECYCLE_FIX02_CODEX_GEMINI_HANDOFF.md`  
**Repository:** Phở Việt QR Ordering (`E:\Project\QR-Ordering-PV`)

---

## 1. Backend Contract Mismatches
**Explicit Status:** **NONE.**

- The frontend implementation strictly adheres to the contracts specified in `TABLE_SESSION_LIFECYCLE_FIX01_API_CONTRACT.md` and `TABLE_SESSION_LIFECYCLE_FIX02_CODEX_GEMINI_HANDOFF.md`.
- `sessionLifecycle` projection fields (`canCloseEmpty`, `isExpired`, `orderCount`, `canClosePaid`, `blockedReason`) are consumed as authoritative informational hints, with clean fallback to `session.pinState` and `session.orderCount` when `sessionLifecycle` is absent or null.
- `POST /api/owner/table-sessions/{sessionId}/close-empty` is invoked with UUIDv4 `requestId`, `expectedVersion`, `reason`, and `confirm: true`.
- Idempotent request IDs are retained across network retries until the server acknowledges completion.

---

## 2. File Ownership & Scope Confirmation
Gemini confirms strictly adhering to file ownership boundaries:
- **No Codex files touched:** Gemini did NOT edit `src/server/**`, `src/app/api/**` lifecycle routes, Supabase migrations (`supabase/migrations/**`), RPC functions, or DB integration test fixtures.
- **Clean Code A02 & Lint Integrity:** All explicit `any` types were replaced with typed DTOs and guards. `npm run lint` and `npm run typecheck` pass with **0 errors and 0 warnings**.
- **Daily Revenue Report Finding:** Gemini acknowledges Codex's finding regarding the test fixture filtering (dine-in 24690 + takeaway 777). No frontend changes were needed or made for this issue.

---

## 3. Real Browser E2E Test Suite Upgrades (UI1 – UI10)
- The Playwright Chromium test runner (`tests/integration/table-session-lifecycle-browser.mjs`) was upgraded:
  - **UI1:** Upgraded with deep assertions: verified table identity in alertdialog (`Kết thúc phiên trống · Bàn 01 (Trống mở)`), plain Vietnamese confirmation body, network request payload verification, 200 OK response synchronization, Postgres DB status verification (`status='closed'`, `closed_at IS NOT NULL`, audit count = 1), and post-mutation UI badge (`Bàn trống`, `Mở phiên` button).
  - **UI5 & UI6:** Verified multi-tab synchronization where Tab B auto-closes stale sheets upon session close by Tab A, toasts `"Trạng thái bàn đã thay đổi ở thiết bị khác"`, allows Tab B to open a fresh session on the table, and verifies Tab A immediately reflects the new session without manual F5 browser reload.
  - **UI7:** Verified 409 conflict rejection on stale commands (`SESSION_ALREADY_CLOSED`) and rejection of empty-close on sessions with orders (`SESSION_HAS_ORDERS`).
  - **UI8:** Verified that "Tạo PIN mới" generates a new encrypted PIN without modifying `code_expires_at` in Postgres.
  - **UI9:** Verified session isolation and zero order/grant leakage across tables.
  - **UI10:** Verified 0px horizontal scroll overflow across 320px, 375px, 390px, 430px, and 1280px viewports, and verified modal Escape key dismissal.
- Output evidence recorded in `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_BROWSER_E2E.json` (**10/10 PASS, 0 console errors**).

---

## 4. Release Blocker Checklist for Codex / Release Owner
1. **Remote Database Migration Parity:**
   - As noted in Codex FIX02 handoff, remote staging and production databases are missing migration `20261028000100_table_session_lifecycle_fix01.sql`.
   - Migration parity must be applied by the release owner before promoting the frontend build to staging or production.
2. **Backend Broad Integration Tests:**
   - With Codex's fixture fix for daily-revenue (`takeaway` filtering), all backend integration tests should now pass 100%.
