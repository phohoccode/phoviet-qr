# TABLE SESSION LIFECYCLE FIX01 — GEMINI IMPLEMENTATION REPORT

**Date:** 2026-10-28  
**Author:** Gemini (Owner UI / Frontend Pair)  
**Role & Ownership:** Owner of `src/components/owner/**`, owner view-models, owner frontend adapters (`api-client.ts`), UI unit tests, and Playwright Chromium browser E2E tests. No backend SQL/RPC, Supabase migrations, or server-side services modified.  
**Repository:** Phở Việt QR Ordering (`E:\Project\QR-Ordering-PV`)  
**Design Standards:** Emerald theme `#35977D`, Be Vietnam Pro font, Mobile-first responsive (320px - 1280px), Vietnamese localization.

---

## 1. Architectural Architecture & Component Hierarchy

```mermaid
graph TD
    A[OwnerShell] --> B[TableManagementView]
    B --> C[Table Cards Grid]
    B --> D[CloseEmptySessionDialog]
    B --> E[TableBillSettlementSheet]
    E --> F[CloseEmptySessionDialog]
    E --> G[PIN Controls & Disclaimer]
    B -.-> H[table-lifecycle-view-model.ts]
    E -.-> H
    D -.-> I[closeEmptyOwnerSession API Adapter]
```

---

## 2. Implemented Components & Modules

### 2.1 `src/components/owner/tables/table-lifecycle-view-model.ts`
Created a lightweight, pure view-model to eliminate client timer biases and ensure that server-provided states are the sole source of truth.

- **Status Determination (`getTableAuthoritativeStatus`):**
  - Evaluates table status strictly from server fields: `session.status`, `session.paymentStatus`, `session.pinState`, and `session.orderCount`.
  - Supported discrete states:
    - `empty`: No active session exists. Ready for "Mở phiên".
    - `active_empty`: Active session with 0 orders. Eligible for "Kết thúc phiên trống".
    - `active_occupied`: Active session with 1+ orders.
    - `paid_occupied`: Session paid in full but table not yet physically released by owner.
    - `expired_empty`: Session expired with 0 orders. Eligible for "Kết thúc phiên hết hạn".
    - `expired_unpaid`: Session expired with unpaid orders. Protected against accidental empty close.
    - `closed`: Session marked closed on backend.
    - `inactive`: Table disabled by owner.
- **Badge Configuration (`getTableStatusBadgeConfig`):**
  - Maps authoritative status to localized badges with Emerald-consistent color coding:
    - `active_occupied`: Emerald badge (`bg-emerald-50 text-emerald-700 border-emerald-200`) — `"Đang phục vụ · Có khách"`
    - `active_empty`: Blue/neutral badge (`bg-blue-50 text-blue-700 border-blue-200`) — `"Đang mở · Chưa có món"`
    - `expired_empty`: Amber badge (`bg-amber-50 text-amber-700 border-amber-200`) — `"Phiên đã hết hạn · 0 món"`
    - `expired_unpaid`: Rose badge (`bg-rose-50 text-rose-700 border-rose-200`) — `"Hết hạn · Chưa thanh toán"`
    - `paid_occupied`: Purple badge (`bg-purple-50 text-purple-700 border-purple-200`) — `"Đã thanh toán · Chờ giải phóng"`
    - `empty`: Slate badge (`bg-slate-100 text-slate-700 border-slate-200`) — `"Bàn trống"`
- **Staleness Detector (`checkSessionStaleness`):**
  - Compares the currently inspected session ID and version against fresh table list snapshots.
  - Returns `isStale: true` and detailed reason if another device closed or modified the session.
- **Safety Gate Helper (`getCannotOpenSessionReason`):**
  - Returns localized explanatory messages if an owner attempts to open a session on an occupied or unreleased table.

### 2.2 `src/components/owner/tables/CloseEmptySessionDialog.tsx`
Built an accessible confirmation modal conforming to WAI-ARIA `role="alertdialog"` standards.

- **Props Interface:**
  - `isOpen: boolean`: Controls modal visibility.
  - `tableName: string`: Identifies the target table clearly (e.g. "Bàn 01").
  - `sessionStatus: 'active' | 'expired'`: Customizes dialog messaging.
  - `orderCount: number`: Displays order count (enforcing zero-order visibility).
  - `isSubmitting: boolean`: Disables buttons during flight to prevent double-submissions.
  - `onConfirm: () => Promise<void> | void`: Invokes server close mutation.
  - `onCancel: () => void`: Cancels modal.
- **Accessibility & UX Features:**
  - `role="alertdialog"` with `aria-modal="true"` and `aria-labelledby="close-session-title"`.
  - Global `keydown` listener listening for `Escape` key for rapid dismissal.
  - Explicit warning notice:
    > "Lưu ý: Sau khi kết thúc, mã PIN và quyền truy cập QR Quick của lượt khách này sẽ bị vô hiệu hóa ngay lập tức. Bàn sẽ trở về trạng thái trống để mở phiên mới."
  - Mobile touch-target sizing (minimum 44px height for buttons).

### 2.3 `src/components/owner/tables/TableBillSettlementSheet.tsx`
Enhanced the bottom settlement sheet to handle both full billing settlement and empty session termination seamlessly.

- **Empty Session Termination Integration:**
  - When `isSessionEmptyAndZeroOrders === true` and `session.paymentStatus !== 'paid'`, renders a prominent secondary action button:
    - `"Kết thúc phiên trống (0 món)"` (for active empty sessions)
    - `"Kết thúc phiên hết hạn"` (for expired empty sessions)
  - Clicking this button opens `CloseEmptySessionDialog` without forcing the owner into checkout.
  - If the parent component does not supply an `onEndEmptySession` handler, provides an automatic fallback invoking `closeEmptyOwnerSession(table.session.id, { reason: ... })`.
- **PIN Rotation Clarification:**
  - Disentangled the PIN action from session TTL.
  - Added a dedicated "Tạo PIN mới" button in the unrevealed state.
  - Placed a permanent disclaimer:
    > `* Lưu ý: Đổi PIN chỉ cấp mã số mới cho khách, không gia hạn thời hạn của phiên bàn.`
- **Accessibility & Stability:**
  - Wrapped `handleAnimatedClose` with `useCallback` to prevent infinite re-renders under React 19.
  - Added `Escape` key listener for closing the bottom sheet.
  - Synchronized `onTableUpdated` across all mutations so parent table cards update immediately without full page reloads.

### 2.4 `src/components/owner/tables/TableManagementView.tsx`
Updated the main table dashboard view:

- Rendered authoritative badges directly on table cards using `getTableAuthoritativeStatus` and `getTableStatusBadgeConfig`.
- Injected `checkSessionStaleness` into the refresh lifecycle:
  - If `selectedTableForDetail` is open when a refresh arrives, and the session ID no longer matches or is closed, automatically closes the sheet and triggers:
    `toast.info("Trạng thái bàn đã thay đổi ở thiết bị khác");`
- Added `aria-label="Làm mới danh sách bàn"` on the refresh button for screen readers.
- Injected `CloseEmptySessionDialog` directly into the card actions for fast, single-click empty session closure.

### 2.5 `src/features/owner/api-client.ts`
Added typed client adapter:
```typescript
export async function closeEmptyOwnerSession(
  sessionId: string,
  payload: {
    expectedVersion?: number;
    reason?: 'empty' | 'expired';
    confirm?: boolean;
    requestId?: string;
  }
): Promise<{ data: SessionLifecycleResult | null; error: Error | null }>
```
- Sends `POST /api/owner/table-sessions/{sessionId}/close-empty` with `requestId` (UUIDv4) for idempotent server processing.
- Handles 409 conflict errors (`SESSION_ALREADY_CLOSED`, `SESSION_STATE_CHANGED`, `SESSION_HAS_ORDERS`) gracefully and returns structured domain error objects.

---

## 3. Style & Theme Consistency
- Strictly adhered to Phở Việt QR Ordering design system:
  - Primary Theme: Emerald `#35977D` (`emerald-600`, `emerald-700`, `emerald-50`).
  - Typography: `font-sans` with Be Vietnam Pro.
  - Mobile-first CSS: Flex layouts with `flex-col sm:flex-row`, text truncation, and zero horizontal scrollbar on viewports as narrow as 320px.
