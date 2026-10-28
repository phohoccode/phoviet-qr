# TABLE SESSION LIFECYCLE FIX02 — GEMINI BROWSER ACCEPTANCE REPORT

**Date:** 2026-10-28  
**Author:** Gemini (Owner UI / Frontend Pair)  
**Execution Environment:**
- **Local Supabase Database:** Container `supabase_db_qr-ordering-p1c02-local` (`http://127.0.0.1:15421`).
- **Next.js Web Server:** Isolated dev instance spawned on port `51595` with development webpack build.
- **Chromium Automation:** Playwright Chromium with multi-context isolation (`tests/integration/table-session-lifecycle-browser.mjs`).
- **Machine-Readable Evidence:** `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_BROWSER_E2E.json`.

---

## 1. Executive Summary & Acceptance Matrix

| Scenario ID | Test Scenario | Browser Context | Expected Behavior | Actual Behavior | Result |
|:---:|---|:---:|---|---|:---:|
| **UI1** | Active empty session close | Context A | Direct CTA "Kết thúc phiên trống (0 món)" frees table without fake billing | Dialog verified with table name, payload/response asserted, Postgres `status='closed'`, table returns to `Bàn trống` | **PASS** |
| **UI2** | Expired empty session close & reopen | Context A | Shows authoritative badge "Phiên đã hết hạn · 0 món", closes session, allows fresh session creation | Closes expired empty session, generates fresh session with new UUID and new PIN in DB | **PASS** |
| **UI3** | Expired session with unpaid order | Context A | Empty close CTA is blocked; routes owner to bill settlement | Accidental empty close CTA is hidden; forces checkout flow for completed order | **PASS** |
| **UI4** | Paid occupied table protection | Context A | Displays "Đã thanh toán · Chờ giải phóng"; table locked until owner releases | Table card shows paid badge, release modal executed, table flips to `Bàn trống` | **PASS** |
| **UI5** | Multi-tab / multi-device stale detection | Context A & B | Tab A closes session; Tab B auto-closes stale sheet, warns owner, allows Tab B to open new session | Tab B sheet auto-closes on refresh, toast shown, Tab B opens fresh session with 0 orders | **PASS** |
| **UI6** | Seamless session reopen reflection | Context A | Tab A immediately reflects session reopened by Tab B without manual F5 | Tab A card flips from empty to active without browser page reload (F5) | **PASS** |
| **UI7** | Conflict (409) & network error handling | Context A / API | Stale commands and invalid transitions return 409 and domain error codes | Rejects closed session with 409 `SESSION_ALREADY_CLOSED`; rejects session with orders with 409 `SESSION_HAS_ORDERS` | **PASS** |
| **UI8** | PIN rotation disclaimer & TTL preservation | Context A | "Tạo PIN mới" rotates PIN without extending `code_expires_at` | New PIN generated, DB timestamp `code_expires_at` strictly unchanged, disclaimer verified | **PASS** |
| **UI9** | Guest isolation & data privacy | DB / Context A | Closed sessions cannot access active orders or subsequent sessions | Tokens from closed sessions revoked; Table 01 has 0 orders, Table 03 order isolated | **PASS** |
| **UI10** | Responsive layout & accessibility | Context A | 320px to 1280px without overflow; Escape key dismisses modals | Verified 320px, 375px, 390px, 430px, 1280px with 0px overflow; Escape dismisses modal | **PASS** |

**Total Matrix Score:** **10/10 PASS (100%)**  
**Console Errors:** **0**  
**Page Errors:** **0**

---

## 2. In-Depth Scenario Evidence & Telemetry

### 2.1 UI1: Active Empty Session Close
- **Target:** Table 01 (`Bàn 01 (Trống mở)`), live session `0073e0ab-7c42-48a2-a4b8-6a0de1ed40f3`, 0 orders, 0đ total.
- **User Actions:**
  1. Clicked `"Chi tiết"` on Table 01 card.
  2. Verified secondary button `"Kết thúc phiên trống (0 món)"` and notice text.
  3. Clicked `"Kết thúc phiên trống (0 món)"` to open `role="alertdialog"`.
  4. Verified dialog title contains `"Kết thúc phiên trống · Bàn 01 (Trống mở)"`.
  5. Verified body text: `"Phiên bàn hiện tại chưa phát sinh đơn hàng nào (0 món)."`, `"hết hiệu lực ngay lập tức"`, `"Bàn sẽ trở lại trạng thái Bàn trống để mở phiên mới và cấp mã PIN mới."`.
  6. Clicked `"Xác nhận kết thúc phiên"`.
- **Observed Network Payload:**
  ```json
  {
    "confirm": true,
    "reason": "empty",
    "expectedVersion": 1,
    "requestId": "2f42a63d-b4b1-4bb5-866f-c1f96e474584"
  }
  ```
- **Observed Network Response:**
  - Status: `200 OK`
  - Action: `"close_empty"`
  - Session Status: `"closed"`
- **Postgres Database State:**
  - `SELECT status, closed_at IS NOT NULL FROM public.table_sessions WHERE id = '0073e0ab...';` -> `closed|t`
  - `SELECT count(*) FROM public.table_session_lifecycle_audit_log WHERE table_session_id = '0073e0ab...' AND action = 'close_empty';` -> `1`
- **Observed UI State:** Table 01 card reflects `"Bàn trống"` badge and `"Mở phiên"` button. Bottom sheet is closed.

### 2.2 UI2: Expired Empty Session Close & Reopen
- **Target:** Table 02 (`Bàn 02 (Hết hạn trống)`), session expired 10 minutes ago, 0 orders.
- **Observed UI:** Table card immediately renders authoritative badge `"Phiên đã hết hạn · 0 món"`.
- **User Actions:**
  1. Opened sheet, clicked `"Kết thúc phiên hết hạn (0 món)"`.
  2. Confirmed in alertdialog (`reason: "expired"`).
  3. Table card became `"Bàn trống"`.
  4. Clicked `"Mở phiên"` and confirmed.
- **Observed Output:** Dialog announced `"Bàn đã sẵn sàng nhận đơn"` and `"MÃ XÁC NHẬN BÀN"`. Postgres database confirmed the new session ID differs from the old session ID.

### 2.3 UI3: Expired Session with Unpaid Order Protection
- **Target:** Table 03 (`Bàn 03 (Hết hạn có món)`), 1 order of Phở Bò Tái (65.000đ).
- **Observed UI:** Badge rendered `"Phiên đã hết hạn · Chưa thanh toán"`.
- **Validation:** Inspected DOM inside bottom sheet; button matching `/Kết thúc phiên trống/` had `count === 0` (completely absent). Primary CTA was `"Chốt hóa đơn"`. Accidental empty closure is impossible.

### 2.4 UI4: Paid Occupied Table Protection
- **Target:** Table 04 (`Bàn 04 (Đã thanh toán)`).
- **User Actions:**
  1. Completed checkout and confirmed cash collection (`confirm_received`).
  2. Table card badge transitioned to `"Đã thanh toán · Chờ giải phóng"` (`bg-[#FEF6EE] text-[#8A4D00]`).
  3. Owner opened sheet and clicked `"Hoàn tất & Giải phóng bàn"`.
  4. Confirmed release in dialog.
- **Observed Output:** Session status transitioned to `closed`, audit log recorded settlement close, and table returned to `"Bàn trống"`.

### 2.5 UI5: Multi-Tab Concurrency & Stale Session Interception
- **Setup:** Two isolated Playwright browser contexts:
  - Context A (Owner Primary Tab)
  - Context B (Owner Secondary Tab)
- **User Actions:**
  1. Context B opened detail sheet for Table 05 (`Bàn 05 (Đa thiết bị)`).
  2. Context A closed Table 05 empty session via `close-empty`.
  3. Context B triggered refresh (or focus boundary).
- **Observed Output:** Context B detected `checkSessionStaleness` was true, automatically unmounted the detail sheet, toasted `"Trạng thái bàn đã thay đổi ở thiết bị khác"`, and displayed Table 05 as vacant.
- **Subsequent Action:** Context B clicked `"Mở phiên"` on Table 05. A fresh session was opened on Context B with 0 orders and a new UUID, proving complete recovery from stale states.

### 2.6 UI6: Seamless Session Reopen Reflection
- **User Actions:** Without manual F5 browser reload, Context A triggered table refresh.
- **Observed Output:** Context A immediately picked up the new session created by Context B on Table 05, displaying `"Chi tiết"` and active badges.

### 2.7 UI7: Conflict (409) & Network Error Handling
- **User Actions:** Dispatched direct API requests to simulate race conditions and invalid transitions:
  1. Replaying close against already closed Table 01 session returned HTTP `409` with code `SESSION_ALREADY_CLOSED`.
  2. Sending close-empty against Table 03 session (which contains active orders) returned HTTP `409` with code `SESSION_HAS_ORDERS`.
- **Observed Output:** No 500 server errors, no unhandled exceptions, and strict rejection of unauthorized state transitions.

### 2.8 UI8: PIN Rotation Disclaimer & TTL Preservation
- **Target:** Table 06 (`Bàn 06 (Xoay PIN)`).
- **User Actions:**
  1. Captured initial `code_expires_at` from database.
  2. Opened detail sheet -> `"Mã PIN & QR Bàn"`.
  3. Verified disclaimer: `* Lưu ý: Đổi PIN chỉ cấp mã số mới cho khách, không gia hạn thời hạn của phiên bàn.`.
  4. Clicked `"Tạo PIN mới"` and confirmed.
- **Database Verification:**
  - `code_expires_at` after rotation was identical to initial timestamp (`assert.equal(initialExpiry, afterExpiry.trim())`).
  - Rotation generates a new encrypted PIN without extending TTL by even 1 millisecond.

### 2.9 UI9: Guest Isolation & Data Privacy
- **Database Verification:**
  - Querying `SELECT count(*) FROM public.orders WHERE table_session_id = '{sess1Id}';` returned `0`.
  - Orders from Table 03 were strictly isolated to Table 03's session ID and not accessible by Table 01 or Table 05.

### 2.10 UI10: Responsive Viewports & Accessibility
- **Viewport ScrollWidth Measurements:**
  - `320px` (iPhone SE small): `scrollWidth = 320px` (`overflow: false`)
  - `375px` (iPhone standard): `scrollWidth = 375px` (`overflow: false`)
  - `390px` (iPhone 14): `scrollWidth = 390px` (`overflow: false`)
  - `430px` (iPhone Pro Max): `scrollWidth = 430px` (`overflow: false`)
  - `1280px` (Desktop): `scrollWidth = 1280px` (`overflow: false`)
- **Accessibility:**
  - Pressing keyboard `Escape` dismissed open modals and detail sheets cleanly.
  - Buttons comply with 44px minimum touch targets on mobile viewports.
