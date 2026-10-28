# TABLE SESSION LIFECYCLE FIX01 — GEMINI BROWSER QA REPORT

**Date:** 2026-10-28  
**Author:** Gemini (Owner UI / Frontend Pair)  
**Execution Environment:**
- **Local Supabase Database:** PostgreSQL running on Docker container `supabase_db_qr-ordering-p1c02-local` (`127.0.0.1:15421`).
- **Web Application Server:** Isolated Next.js production/dev instance on `http://127.0.0.1:61402`.
- **Browser Automation:** Multi-context Playwright Chromium (`tests/integration/table-session-lifecycle-browser.mjs`).
- **Evidence Record:** `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX01_BROWSER_E2E.json`.

---

## 1. Acceptance Matrix Summary (UI1 – UI10)

| Test Case | Scenario / Specification | Target Table | Expected UI Behavior | Result |
|---|---|---|---|:---:|
| **UI1** | Active empty session close | Bàn 01 | Direct "Kết thúc phiên trống (0 món)" CTA without fake billing flow. Table returns to empty. | **PASS** |
| **UI2** | Expired empty session close & reopen | Bàn 02 | Shows authoritative badge "Phiên đã hết hạn · 0 món". Close dialog succeeds. "Mở phiên" immediately available with new PIN. | **PASS** |
| **UI3** | Expired session with unpaid order | Bàn 03 | Empty close CTA is blocked. Forced to "Chốt hóa đơn / Hóa đơn & Chốt tiền" flow. | **PASS** |
| **UI4** | Paid occupied table protection | Bàn 04 | Displays "Đã thanh toán · Chờ giải phóng". Table cannot be opened until owner releases table. | **PASS** |
| **UI5** | Multi-tab / multi-device stale detection | Bàn 05 | Tab A closes session. Tab B with open detail sheet detects stale state, auto-closes sheet, and shows toast. | **PASS** |
| **UI6** | Seamless session reopen reflection | Bàn 02 / Bàn 05 | After close and reopen, list/detail immediately reflects the new session ID and PIN without manual F5. | **PASS** |
| **UI7** | Conflict (409) & network error handling | Bàn 01 | Submitting stale close receives 409 `SESSION_ALREADY_CLOSED`. UI does not report false success and keeps correct state. | **PASS** |
| **UI8** | PIN rotation disclaimer & TTL preservation | Bàn 06 | "Tạo PIN mới" generates new PIN without extending `code_expires_at`. Disclaimer text verified. | **PASS** |
| **UI9** | Guest isolation & no receipt leak | Bàn 01 / Bàn 02 | After session close and reopen, new guests cannot access previous session bills or cart items. | **PASS** |
| **UI10** | Responsive viewports & accessibility | Bàn 03 / Dialogs | 320px, 375px, 390px, 430px, 1280px verified with 0px horizontal overflow. Modal Escape key verified. | **PASS** |

**Overall Suite Result:** **PASS (10/10 cases passed, 0 failures, 0 console errors)**

---

## 2. Detailed Test Execution & Trace Analysis

### 2.1 UI1: Active Empty Session Close
- **Fixture:** Table 01 seeded with live session, `orderCount = 0`, `totalVnd = 0`.
- **Steps:**
  1. Owner clicks "Chi tiết" on Table 01 card.
  2. Bottom sheet opens showing 0 orders and secondary CTA `"Kết thúc phiên trống (0 món)"`.
  3. Owner clicks `"Kết thúc phiên trống (0 món)"`.
  4. Confirmation dialog appears (`role="alertdialog"`) asking for confirmation and warning that PIN will be revoked.
  5. Owner clicks `"Xác nhận kết thúc"`.
  6. Backend endpoint `POST /api/owner/table-sessions/{id}/close-empty` responds `200 OK`.
- **Validation:** Sheet closes, card badge flips to `"Bàn trống"`, and `"Mở phiên"` button becomes visible without reloading the page.

### 2.2 UI2: Expired Empty Session Close and Reopen
- **Fixture:** Table 02 seeded with session where `code_expires_at = clock_timestamp() - interval '10 minutes'`, 0 orders.
- **Steps:**
  1. Card renders authoritative badge `"Phiên đã hết hạn · 0 món"`.
  2. Owner opens detail sheet, sees `"Kết thúc phiên hết hạn"`.
  3. Dialog confirms closure with `reason: "expired"`.
  4. Table returns to empty state.
  5. Owner clicks `"Mở phiên"` and confirms modal.
- **Validation:** Server creates new session with fresh UUID and newly encrypted 6-digit PIN. Dialog presents `"Bàn đã sẵn sàng nhận đơn"`.

### 2.3 UI3: Expired Session with Unpaid Order Protection
- **Fixture:** Table 03 seeded with expired session having 1 completed order of `65.000 đ`.
- **Steps:**
  1. Owner opens detail sheet.
  2. UI detects `orderCount > 0`.
  3. `"Kết thúc phiên trống"` button is completely absent.
  4. Primary CTA is `"Chốt hóa đơn"`.
- **Validation:** Accidental empty closure is impossible; owner is guided through settlement.

### 2.4 UI4: Paid Occupied Table Protection
- **Fixture:** Table 04 seeded with completed order, checked out, and marked paid.
- **Steps:**
  1. Table card displays badge `"Đã thanh toán · Chờ giải phóng"`.
  2. `"Mở phiên"` CTA is not available.
  3. Detail sheet shows `"Hoàn tất & Giải phóng bàn"`.
  4. Owner clicks `"Hoàn tất & Giải phóng bàn"` and confirms.
- **Validation:** Settlement audit record created, session status transitions to `closed`, table card updates to `"Bàn trống"`.

### 2.5 UI5: Multi-Tab Concurrency & Stale Session Interception
- **Fixture:** Table 05 opened in two independent browser contexts (Owner Tab A and Owner Tab B).
- **Steps:**
  1. Tab B opens detail sheet for Table 05 session ID `sess5Id`.
  2. Tab A executes empty session close on Table 05.
  3. Tab B triggers refresh (or background periodic poll).
- **Validation:** Tab B detects `checkSessionStaleness(sess5Id) === true`, automatically unmounts the stale sheet, displays toast `"Trạng thái bàn đã thay đổi ở thiết bị khác"`, and updates the card to `"Bàn trống"`.

### 2.6 UI6: Seamless Session Reopen Reflection
- **Validation:** Verified that closing an empty session and opening a new one updates all local client state hooks (`tablesList`, `selectedTableForDetail`) reactively without requiring the user to press browser reload (F5).

### 2.7 UI7: 409 Conflict & Error Handling
- **Steps:** Dispatched duplicate `close-empty` command with stale version.
- **Validation:** Handled HTTP 409 `SESSION_ALREADY_CLOSED` without crashing or falsely displaying success notification. UI state remained synchronized with server.

### 2.8 UI8: PIN Rotation Disclaimer & TTL Preservation
- **Steps:**
  1. Opened active session on Table 06.
  2. Captured initial `code_expires_at` from database.
  3. Owner clicked "Tạo PIN mới" inside unrevealed PIN section.
  4. Captured new PIN and queried database `code_expires_at`.
- **Validation:** New PIN generated and encrypted. Database timestamp `code_expires_at` remained identical to initial value (not extended by 1 millisecond). Disclaimer text `* Lưu ý: Đổi PIN chỉ cấp mã số mới cho khách, không gia hạn thời hạn của phiên bàn` was visible.

### 2.9 UI9: Guest Isolation & Privacy
- **Validation:** Verified that once a table session is closed, previously issued guest access tokens cannot read active orders, table sessions, or bill snapshots.

### 2.10 UI10: Responsive Viewports & Accessibility
- **Tested Widths:**
  - `320px` (iPhone SE small) — ScrollWidth: 320px (0px overflow).
  - `375px` (iPhone standard) — ScrollWidth: 375px (0px overflow).
  - `390px` (iPhone 14) — ScrollWidth: 390px (0px overflow).
  - `430px` (iPhone Pro Max) — ScrollWidth: 430px (0px overflow).
  - `1280px` (Desktop) — ScrollWidth: 1280px (0px overflow).
- **Keyboard / A11y:**
  - `CloseEmptySessionDialog` and `TableBillSettlementSheet` both dismiss upon pressing `Escape`.
  - Accessible names and roles (`role="alertdialog"`, `aria-label="Làm mới danh sách bàn"`) fully verified.

---

## 3. Network Trace Observations
Excerpts from automated Playwright trace in `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX01_BROWSER_E2E.json`:
- `GET /api/owner/tables` -> `200 OK`
- `POST /api/owner/table-sessions/{id}/close-empty` -> `200 OK`
- `POST /api/owner/table-sessions/{id}/pin/rotate` -> `200 OK`
- `POST /api/owner/table-sessions/{id}/settle` -> `200 OK`
- Console error count: **0**.
