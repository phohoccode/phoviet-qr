# TABLE SESSION LIFECYCLE FIX01 — GEMINI BACKEND HANDOFF

**Date:** 2026-10-28  
**From:** Gemini (Owner UI / Frontend Pair)  
**To:** Codex (Backend / Server Pair)  
**Reference Contract:** `docs/handoffs/TABLE_SESSION_LIFECYCLE_FIX01_API_CONTRACT.md`  
**Repository:** Phở Việt QR Ordering (`E:\Project\QR-Ordering-PV`)

---

## 1. Architectural Boundary & File Ownership Confirmation
Gemini confirms adherence to the team contract and file ownership boundaries:
1. **Frontend Scope Owned by Gemini:**
   - `src/components/owner/tables/table-lifecycle-view-model.ts` (Authoritative status and staleness resolution)
   - `src/components/owner/tables/CloseEmptySessionDialog.tsx` (WAI-ARIA accessible confirmation modal)
   - `src/components/owner/tables/TableBillSettlementSheet.tsx` (Empty close CTA, PIN disclaimer, Escape key handler)
   - `src/components/owner/tables/TableManagementView.tsx` (Authoritative badges, real-time staleness interception)
   - `src/components/owner/OwnerShell.tsx` (Session lifecycle callback plumbing)
   - `src/features/owner/api-client.ts` (`closeEmptyOwnerSession` typed adapter)
   - `tests/ui/owner/table-session-lifecycle.test.ts` (19 component unit tests)
   - `tests/integration/table-session-lifecycle-browser.mjs` (UI1–UI10 Playwright Chromium E2E test suite)
2. **Backend Scope Strictly Preserved (Codex Owned):**
   - No SQL migrations modified (`supabase/migrations/**`).
   - No RPC functions or database triggers touched.
   - No backend routes or services modified (`src/server/table-sessions/**`, `src/app/api/**`).
   - Types and DTO contracts respected as defined in `docs/handoffs/TABLE_SESSION_LIFECYCLE_FIX01_API_CONTRACT.md`.

---

## 2. API Contract Verification & Integration Status

| Contract Requirement | Codex Implementation | Gemini UI Integration | Status |
|---|---|---|:---:|
| `GET /api/owner/tables` `sessionLifecycle` object | Provides `canCloseEmpty`, `isExpired`, `orderCount`, `blockedReason` | Consumed as presentation hints; authoritative server state prioritized | **VERIFIED** |
| `POST /api/owner/table-sessions/{id}/close-empty` | Accepts `expectedVersion`, `reason: 'empty' \| 'expired'`, `confirm: true` | Invoked via `closeEmptyOwnerSession` with UUIDv4 `requestId` | **VERIFIED** |
| Idempotent replay on duplicate `requestId` | Replays identical result safely | Client adapter generates unique `requestId` per distinct user click | **VERIFIED** |
| 409 `SESSION_ALREADY_CLOSED` | Returns conflict details | Caught by UI, triggers toast `"Trạng thái bàn đã thay đổi ở thiết bị khác"`, auto-dismisses modal, and triggers table refetch | **VERIFIED** |
| 409 `SESSION_HAS_ORDERS` | Blocks empty closure if orders exist | Caught by UI; empty close button suppressed when `orderCount > 0` | **VERIFIED** |
| PIN Rotation without TTL extension | Rotates credential, preserves `code_expires_at` | "Tạo PIN mới" labeled accurately with disclaimer `* Đổi PIN không gia hạn phiên` | **VERIFIED** |

---

## 3. Integration Testing & E2E Validation Results
- **Vitest Integration Suite:** `tests/integration/table-session-lifecycle.test.ts` passed 7/7 tests against real local Supabase (`127.0.0.1:15421`).
- **Chromium Multi-Context E2E Suite:** `tests/integration/table-session-lifecycle-browser.mjs` passed 10/10 test cases (UI1–UI10) on real browser contexts.
- **Evidence Output:** Recorded in `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX01_BROWSER_E2E.json`.

---

## 4. Notes & Recommendations for Future Iterations
1. **Periodic Background Polling:**
   Currently, table status refetches on user actions, sheet closures, and explicit refresh button clicks. When WebSockets or Supabase Realtime channels are active, `checkSessionStaleness` immediately triggers. For low-bandwidth mobile connections, a gentle 15-second background heartbeat keeps stale sheets to an absolute minimum.
2. **Atomic "Kết thúc phiên & Mở phiên mới":**
   If store owners request a single-button "Đổi khách" (End current empty session and immediately open a new session in one click), Codex could consider exposing an atomic composite RPC `close_and_reopen_table_session` with strict version checking. For FIX01, the two-step flow (`Kết thúc phiên` -> `Mở phiên mới`) is completely safe, transparent, and verified.
