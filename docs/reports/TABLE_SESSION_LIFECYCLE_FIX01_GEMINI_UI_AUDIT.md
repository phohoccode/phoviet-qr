# TABLE SESSION LIFECYCLE FIX01 — GEMINI UI AUDIT REPORT

**Date:** 2026-10-28  
**Author:** Gemini (Owner UI / Frontend Pair)  
**Scope:** `src/components/owner/**`, table management views, bill settlement sheets, view-models, owner client adapters, and mobile responsive layout.  
**Repository:** Phở Việt QR Ordering (`E:\Project\QR-Ordering-PV`)  
**Design Standards:** Vietnamese UI, Emerald theme `#35977D`, Be Vietnam Pro typography, Mobile-first responsive (320px - 1280px).

---

## 1. Executive Summary & Problem Diagnosis

### 1.1 Reported User Pain Point
Prior to this fix, the table management workflow suffered from critical UX friction and misleading states:
1. **Forced Fake Checkout for Empty Sessions:**
   When a table session was opened mistakenly or expired with 0 orders, store owners could not simply close or reset the table. Instead, the UI forced owners through an exhaustive, fraudulent billing flow:
   `Chi tiết bàn -> Hóa đơn & Chốt tiền -> Chốt hóa đơn -> Xác nhận đã thu -> Hoàn tất & Giải phóng bàn -> reload -> Mở phiên mới`.
   This corrupted operational reporting by generating zero-value settlements and confusing cashier staff.
2. **Stale Table Status Across Devices & Tabs:**
   When a session expired or was closed by another cashier device, the dashboard UI still displayed "Đang phục vụ" (Serving) based on client-side state or stale polling intervals. If an owner clicked actions on a stale session ID, the UI crashed or hung without contextual feedback.
3. **Misleading PIN Rotation Controls:**
   The "Tạo PIN mới" (Generate New PIN) button in the detail sheet was frequently misunderstood as extending the session expiry ("Gia hạn phiên"). Owners assumed rotating the PIN would give guests another 2 hours of session time, whereas backend TTL remained unchanged.
4. **Client Timer Presumption:**
   Some table cards inferred "Bàn trống" (Empty table) purely because a local client countdown reached zero, even when backend orders remained unsettled or unpaid.

---

## 2. Component-by-Component Trace & Findings

### 2.1 `TableManagementView.tsx` (Table Grid & List View)
- **Previous Behavior:**
  - Inferred table status using client-side flags and unstandardized badge combinations.
  - Did not check `sessionLifecycle` metadata from backend `GET /api/owner/tables`.
  - When a table session expired with 0 orders, no direct CTA was available on the table card or within the quick detail view.
  - Refresh button had missing accessibility labels (`aria-label`).
- **Defects Identified:**
  - Client timers were decoupled from authoritative database timestamps (`clock_timestamp()`).
  - No reactive detection of cross-device session termination: if Tab A closed a session, Tab B kept the detail sheet open with obsolete action buttons.

### 2.2 `TableBillSettlementSheet.tsx` (Table Detail & Billing Bottom-Sheet)
- **Previous Behavior:**
  - The sheet was designed almost exclusively for the settlement lifecycle (`begin_checkout`, `cancel_checkout`, `confirm_received`, `close`).
  - In an active or expired session with `orderCount === 0`, the only available primary action buttons were `Chốt hóa đơn` (Begin Checkout) or `Tạo PIN mới`.
  - If an owner clicked `Chốt hóa đơn` for a 0-order table, the backend would generate checkout snapshots with 0 items and force fake cash/transfer confirmation.
  - The PIN section was relegated behind a secondary tab or collapsed section without clear explanatory text regarding session TTL.
- **Defects Identified:**
  - Absence of a dedicated `Kết thúc phiên trống` (Close Empty Session) CTA.
  - Missing keyboard navigation traps and Escape key dismissal listener.
  - No authoritative warning when old PINs and guest grants are revoked.

### 2.3 `table-lifecycle-view-model.ts` (State Resolution Logic)
- **Audit Finding:**
  - Table cards and detail views previously lacked a unified, deterministic view-model to translate server fields into authoritative UI badges.
  - Need an explicit pure mapper: `getTableAuthoritativeStatus(...)` and `getTableStatusBadgeConfig(...)` that strictly respects server fields (`session.status`, `session.paymentStatus`, `session.pinState`, `session.orderCount`, and `sessionLifecycle.canCloseEmpty`).
  - Local client timers must never override server status. If a timer reaches zero but the server reports `open`, the status is `expired_empty` or `expired_unpaid`, NEVER `empty`.

### 2.4 Cross-Device Concurrency & Staleness
- **Audit Finding:**
  - When multiple owner tabs or handheld POS devices are active simultaneously, any state mutation on Tab A (e.g. closing an empty session) leaves Tab B holding a stale reference to `selectedTableForDetail`.
  - Without an explicit staleness check (`checkSessionStaleness`), Tab B attempting an action against a closed session received raw 409 conflict errors that left the modal stuck.
  - Resolution: The UI must detect when the selected table's `currentSessionId` changes or closes, immediately dismiss the stale modal, toast a clear notification (`Trạng thái bàn đã thay đổi ở thiết bị khác`), and trigger an automatic background refetch.

---

## 3. UI/UX Specifications vs Reality Gap

| Specification Requirement | Pre-Fix Status | Gap Severity | Resolution Strategy |
|---|---|---|---|
| Authoritative status rendering | Client-biased, inconsistent badges | High | Centralize in `table-lifecycle-view-model.ts` driven by backend contract |
| Close empty/expired session CTA | Missing; forced fake checkout | Critical | Add `CloseEmptySessionDialog` with direct API `POST /close-empty` |
| Block empty close if orders exist | Unenforced in UI | High | Inspect `orderCount > 0` and route to settlement with clear guidance |
| Paid-occupied table protection | Conflated with empty table | Medium | Badge `Đã thanh toán · Chờ giải phóng` and require owner release confirmation |
| Stale session detection | Silent error or crash | High | Implement `checkSessionStaleness` hook on table refresh |
| PIN rotation clarity | Conflated with session TTL | Medium | Add persistent note: `Đổi PIN không gia hạn phiên` |
| Mobile accessibility & touch targets | Missing Escape listener, potential overflow on 320px | Medium | Add Escape handler, `role="alertdialog"`, flex wrapping, 44px touch targets |

---

## 4. Conclusion & Recommended Action Plan
1. Introduce `table-lifecycle-view-model.ts` as the single frontend source of truth for table badge and status resolution.
2. Build an accessible, focus-trapped `CloseEmptySessionDialog.tsx` component with destructive confirmation.
3. Integrate the `closeEmptyOwnerSession` client adapter into `TableBillSettlementSheet.tsx` and `TableManagementView.tsx`.
4. Add clear PIN rotation disclaimers and surface direct PIN rotation controls.
5. Wire real-time staleness detection into `TableManagementView.tsx`.
6. Validate all 10 UI matrix requirements using automated Chromium E2E testing on local Supabase and Next.js.
