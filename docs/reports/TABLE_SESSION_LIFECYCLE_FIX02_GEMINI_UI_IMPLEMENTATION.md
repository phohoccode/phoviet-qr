# TABLE SESSION LIFECYCLE FIX02 — GEMINI UI IMPLEMENTATION REPORT

**Date:** 2026-10-28  
**Author:** Gemini (Owner UI / Frontend Pair)  
**Task:** TABLE SESSION LIFECYCLE FIX02 — Owner Table UX, Multi-Tab Synchronization, Lint & Real Browser Final Acceptance  
**Repository:** Phở Việt QR Ordering (`E:\Project\QR-Ordering-PV`)  
**Design Standards:** Emerald theme `#35977D`, Be Vietnam Pro typography, Mobile-first responsive (320px - 1280px), Vietnamese localization.

---

## 1. Root Cause Analysis & FIX02 Problem Resolution

### 1.1 UI1 Test Runner Assumption & Response Sync
- **Root Cause:**
  In early FIX01 smoke tests, the test runner asserted an obsolete, hardcoded phrase (`Kết thúc phiên cho ...?`). When the UI was standardized with accessible `role="alertdialog"` headings (`Kết thúc phiên trống · Bàn 01 (Trống mở)`), the test failed to match. Furthermore, the test runner asserted the HTTP response status before waiting for the asynchronous `on("response")` event to resolve, causing intermittent `AssertionError: null !== 200`.
- **FIX02 Resolution:**
  - Upgraded UI1 to perform deep, end-to-end verification without loosening assertions:
    1. Verified explicit table identity in dialog title (`Kết thúc phiên trống · Bàn 01 (Trống mở)`).
    2. Asserted plain Vietnamese confirmation copy stating 0 orders, immediate revocation of PIN/QR Quick credentials, and table liberation.
    3. Monitored network traffic to assert request payload (`confirm: true`, `reason: "empty"`, `expectedVersion: 1`, valid UUIDv4 `requestId`).
    4. Synchronized response arrival (`200 OK`, `action: "close_empty"`).
    5. Queried Postgres directly via Docker (`status = 'closed'`, `closed_at IS NOT NULL`, `audit_log count = 1`).
    6. Verified post-mutation UI state (`Bàn trống` badge, `Mở phiên` button, dialog unmounted).

### 1.2 Multi-Tab Synchronization & Window Focus Recheck
- **Root Cause:**
  When an owner operates across multiple handheld devices or browser tabs (Tab A and Tab B), Tab B was not refetching table data when switching window focus, relying solely on periodic intervals or manual refresh. If Tab A closed a table, Tab B remained open with a stale session reference until an explicit action failed.
- **FIX02 Resolution:**
  - Added a window `focus` event listener in `TableManagementView.tsx` throttled to 3 seconds (`handleFocus`), ensuring that whenever an admin focuses Tab B, it automatically refetches the table list.
  - Coupled with `checkSessionStaleness`, if Tab B has the detail sheet open for a session closed by Tab A, Tab B automatically dismisses the stale sheet, toasts `"Trạng thái bàn đã thay đổi ở thiết bị khác"`, and reflects the table as `"Bàn trống"`.

### 1.3 Safe Request ID Retention for Idempotent Retries
- **Root Cause:**
  Prior implementations generated a fresh `crypto.randomUUID()` inside the mutation `try` block. If a request timed out or network connectivity was momentarily uncertain, clicking the confirmation button again generated a new `requestId`, bypassing the backend's idempotent replay cache.
- **FIX02 Resolution:**
  - Introduced `pendingEndEmptyRequestIdsRef` in `TableManagementView.tsx` and `endEmptyRequestIdRef` in `TableBillSettlementSheet.tsx`.
  - The client generates a UUID once per intent and retains it across retries until the server acknowledges success (`delete ref[sessId]` or `ref.current = null`), guaranteeing true network idempotency under packet loss or retries.

### 1.4 Domain Error Mapping & Staleness Resilience
- **Root Cause:**
  Generic catch blocks converted domain error codes (`SESSION_ALREADY_CLOSED`, `SESSION_STATE_CHANGED`, `SESSION_HAS_ORDERS`, `PAYMENT_PENDING`, `PAYMENT_REVIEW_REQUIRED`) into raw error strings or confusing messages.
- **FIX02 Resolution:**
  - Implemented `getLifecycleErrorMessage(err)` and `isStaleLifecycleError(err)` in `table-lifecycle-view-model.ts`.
  - When a stale error (`409 SESSION_ALREADY_CLOSED` or `409 SESSION_STATE_CHANGED`) occurs, the UI immediately discards optimistic assumptions, toasts an explanation to the owner, closes stale modals, and triggers an authoritative refetch.

---

## 2. File-Level Changes

### 2.1 `src/components/owner/tables/table-lifecycle-view-model.ts`
- **`getTableAuthoritativeStatus`:**
  Now prioritizes `table.sessionLifecycle` when provided by `GET /api/owner/tables` (`lifecycle.isExpired`, `lifecycle.orderCount`, `lifecycle.canClosePaid`), falling back gracefully to `session.pinState` and `session.orderCount` when `sessionLifecycle` is absent or null.
- **`getLifecycleErrorMessage`:**
  Provides plain Vietnamese actionable error messages for all Codex API contract domain codes:
  - `SESSION_HAS_ORDERS`: `"Bàn đã phát sinh đơn hàng. Không thể kết thúc phiên trống. Vui lòng kiểm tra hóa đơn và chốt tiền."`
  - `PAYMENT_PENDING`: `"Giao dịch thanh toán của bàn đang được xử lý. Vui lòng đối soát thanh toán trước khi kết thúc phiên."`
  - `PAYMENT_REVIEW_REQUIRED`: `"Đơn hàng đang chờ duyệt thanh toán. Không thể giải phóng bàn cho đến khi hoàn tất xem xét."`
  - `SESSION_CHECKOUT_PENDING`: `"Bàn đang trong quá trình chốt hóa đơn. Vui lòng hoàn tất hoặc hủy chốt hóa đơn."`
  - `INVALID_STATE_TRANSITION`: `"Trạng thái phiên không hợp lệ để thực hiện thao tác này. Vui lòng làm mới danh sách bàn."`
  - `SESSION_ALREADY_CLOSED`: `"Phiên bàn đã được đóng từ thiết bị khác. Danh sách bàn đang được cập nhật."`
  - `SESSION_STATE_CHANGED`: `"Trạng thái bàn đã thay đổi ở thiết bị khác. Vui lòng làm mới và thử lại."`
- **`isStaleLifecycleError`:**
  Identifies stale conflict codes (`SESSION_ALREADY_CLOSED`, `SESSION_STATE_CHANGED`) to trigger automatic modal teardown and state invalidation.

### 2.2 `src/components/owner/tables/TableManagementView.tsx`
- Added multi-tab window `focus` event listener with 3-second throttle calling `onRefresh?.()`.
- Added `pendingEndEmptyRequestIdsRef = useRef<Record<string, string>>({})` to preserve `requestId` across retry attempts until server confirmation.
- In `handleConfirmEndEmptySession`, intercepted `isStaleLifecycleError(err)` to dismiss the dialog, toast `"Trạng thái bàn đã thay đổi ở thiết bị khác"`, clear the pending request ID, and trigger `onRefresh?.()`.
- Mapped all non-stale errors through `getLifecycleErrorMessage(err)`.

### 2.3 `src/components/owner/tables/TableBillSettlementSheet.tsx`
- Added `endEmptyRequestIdRef = useRef<string | null>(null)` to retain `requestId` across retries.
- In `handleEndEmptySession`, intercepted `isStaleLifecycleError(err)` to dismiss `showConfirmEndEmpty`, trigger `handleAnimatedClose()`, and invoke `onRefreshBill?.()`.
- Mapped non-stale errors through `getLifecycleErrorMessage(err)` into `endEmptyError`.

### 2.4 `tests/ui/owner/table-session-lifecycle.test.ts`
- Added unit tests for `sessionLifecycle` authoritative projection precedence.
- Added comprehensive unit tests asserting all 7 domain error translations.
- Added unit tests verifying `isStaleLifecycleError` detection.
- Suite result: **22/22 unit tests passing (100%)**.

### 2.5 `tests/integration/table-session-lifecycle-browser.mjs`
- Upgraded UI1 to perform full end-to-end assertions (alertdialog text, request payload, response status, Postgres DB state, audit log count, and UI card badge).
- Enhanced UI5: Tab B opens Table 05 sheet -> Tab A closes Table 05 -> Tab B detects stale state, auto-closes sheet, and shows toast -> Tab B opens a fresh session on Table 05 -> verified fresh session ID and 0 orders in database.
- Enhanced UI6: Tab A refetches and immediately reflects the new Table 05 session without manual F5 browser reload.
- Enhanced UI7: Verified 409 conflict rejection on stale commands and rejection of empty-close on sessions with orders (`SESSION_HAS_ORDERS`).
- Enhanced UI9: Verified database isolation and confirmed zero data leakage across sessions.
- Suite result: **10/10 E2E cases passing (100%), 0 console errors**.

---

## 3. Confirmation Copy & State Transitions

### 3.1 Dialog Copy
- **Header:** `"Kết thúc phiên trống · {table.label}"` (or `"Kết thúc phiên hết hạn · {table.label}"`)
- **Body Points:**
  1. `Phiên bàn hiện tại chưa phát sinh đơn hàng nào (0 món).`
  2. `Mã PIN và quyền truy cập QR Quick của khách tại phiên này sẽ hết hiệu lực ngay lập tức.`
  3. `Bàn sẽ trở lại trạng thái Bàn trống để mở phiên mới và cấp mã PIN mới.`
- **Action Buttons:** `"Hủy bỏ"` (secondary) and `"Xác nhận kết thúc phiên"` (destructive primary).

### 3.2 State Transitions
```
[active_empty / expired_empty] 
       │
       ▼ (Owner confirms "Kết thúc phiên trống / hết hạn")
   POST /api/owner/table-sessions/{id}/close-empty
       │
       ▼ (200 OK, audit log created)
[empty / Bàn trống]
       │
       ▼ (Owner clicks "Mở phiên")
   POST /api/owner/tables/{id}/sessions
       │
       ▼ (New session ID, new 6-digit PIN)
[active_empty / Đang phục vụ (0 món)]
```
