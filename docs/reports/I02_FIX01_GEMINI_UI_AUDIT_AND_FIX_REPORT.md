# I02 FIX 01 — GEMINI UI AUDIT & FIX REPORT
**Project:** Phở Việt QR Ordering  
**Branch:** `qr-quick`  
**Role:** Gemini (Frontend, Accessible UX, Browser QA)  
**Theme:** Primary `#35977d`, emerald accents `#1d725e`, background `#fbfdfc`, border `#e9ecea`, typography Be Vietnam Pro  
**Date:** 2026-10-26  

---

## 1. Executive Summary & Audit Baseline

In high-traffic Tet ordering scenarios, requiring restaurant staff to manually deliver 6-digit PINs for every table slows down table turnover. The business goal of **I02** is to enable **QR Quick Mode** (`QR_QUICK`) as the primary dining mode during Tet, while keeping **Exclusive Table Session** protection:
1. Scanning table QR opens the public menu immediately without PIN entry or misleading pre-claim locks.
2. Browsing and adding items to cart does **not** reserve the table; the table remains unclaimed until the first valid dine-in order is committed by the server.
3. The first customer whose order is server-committed wins the table claim. Subsequent customer attempts to place orders receive a clean `TABLE_IN_USE` notification without exposing Customer A's private orders, bill, or receipt.
4. When payment is confirmed, the table enters `checkout_pending` and is **not** immediately marked free. Only an explicit owner action (**"Hoàn tất & Giải phóng bàn"**) releases the table for new diners.
5. In addition to `PIN_REQUIRED` and `QR_QUICK`, an optional `QR_QUICK_WITH_LOCATION` mode allows stores to request browser geolocation without locking out diners who deny permission or have inaccurate GPS.

---

## 2. UI Audit & Key Defects Remediated

### Defect 1: Occupied Table Copy Consistency
- **Previous state:** Multiple components displayed disparate Vietnamese strings (e.g. `"Bàn đang được sử dụng"`, `"Bàn này đã có người đặt"`).
- **Remediation:** Standardized across all customer entrypoints to the unified, customer-friendly string:
  > *"Bàn này đang có khách đặt món. Vui lòng liên hệ quán nếu bạn đang ngồi tại bàn."*
- **Files updated:**
  - `src/components/customer/CustomerQRContainer.tsx`
  - `src/components/customer/QRResolutionStateView.tsx`
  - `src/components/customer/cart/PreCheckoutReview.tsx`
  - `src/types/contracts/exclusive-table-session.ts` (`EXCLUSIVE_SESSION_ERROR_MESSAGES.TABLE_IN_USE`)
  - `tests/ui/customer/exclusive-table-session.test.ts`
  - `tests/ui/customer/tet-qr-quick-exclusive.test.ts`

### Defect 2: Location Verification & Fallback Card (GPS Assistance vs Lockout)
- **Previous state:** Customers on tables configured with `QR_QUICK_WITH_LOCATION` lacked a dedicated accessible permission prompt card, risking infinite loading or unrecoverable dead-ends if browser geolocation was denied or indoor GPS accuracy was poor.
- **Remediation:** Created `src/components/customer/TableLocationAuthCard.tsx` with:
  - Explicit Vietnamese status messages:
    - Default: *"Chế độ đặt món yêu cầu xác thực bạn đang có mặt tại quán để bảo vệ bàn."*
    - Denied: *"Quyền truy cập vị trí bị từ chối. Bạn có thể cấp lại quyền trong cài đặt trình duyệt hoặc nhập mã PIN bàn."*
    - Outside area: *"Vị trí thiết bị nằm ngoài khu vực bàn của quán. Vui lòng kiểm tra lại hoặc liên hệ nhân viên quán."*
    - Inaccurate GPS: *"Độ chính xác GPS hiện tại chưa đủ tin cậy. Vui lòng di chuyển ra nơi thoáng hoặc chuyển sang nhập mã PIN."*
  - Reassurance text: *"Vị trí chỉ được kiểm tra một lần để xác thực phiên bàn và không bao giờ được lưu trữ trên máy chủ."*
  - Direct CTA button *"Cho phép và tiếp tục"* (height >= 44px for touch accessibility).
  - Alternative secondary CTA *"Chuyển sang nhập mã PIN bàn"* ensuring no customer is locked out.
  - Integrated into `CustomerQRContainer.tsx` with `navigator.geolocation.getCurrentPosition`.

### Defect 3: Safe Owner Close Control & Confirmation Dialog
- **Previous state:** Closing a table session used generic text and lacked a confirmation guard, posing a risk of accidental table release while payment or reconciliation was pending.
- **Remediation:** Updated `src/components/owner/tables/TableBillSettlementSheet.tsx`:
  - Button text updated to prominent Vietnamese label: **"Hoàn tất & Giải phóng bàn"**.
  - Added safe `showConfirmClose` modal identifying the table label (e.g. `Bàn 01`) and clearly stating:
    > *"Thao tác này sẽ đóng phiên hiện tại, lưu hóa đơn đã thanh toán và giải phóng bàn cho lượt khách tiếp theo."*
  - Mapped specific server error codes to clear owner notifications:
    - `SESSION_NOT_SETTLED`: *"Bàn chưa được thanh toán đầy đủ."*
    - `SESSION_ORDERS_OUTSTANDING`: *"Vẫn còn đơn hàng đang chờ phục vụ."*
    - `BILL_CHANGED`: *"Hóa đơn bàn đã có thay đổi mới. Vui lòng tải lại trang."*
  - Disabled button with loading indicator during flight to prevent duplicate submissions.

### Defect 4: Owner Mode Selection & Concurrency Guard
- **Component:** `src/components/owner/settings/TableOrderingModeCard.tsx`
  - Provides intuitive radio/card selection for:
    - `PIN_REQUIRED`: Bắt buộc nhập mã PIN 6 số.
    - `QR_QUICK`: Quét QR đặt món nhanh (Khuyên dùng dịp Tết).
    - `QR_QUICK_WITH_LOCATION`: Quét QR nhanh kèm định vị GPS.
  - Warns owner about remote QR risk when selecting `QR_QUICK` and requires an acknowledgment checkbox + min 5 character audit reason.
  - Sends `expectedVersion` with optimistic concurrency guard (409 stale version conflict automatically triggers reload).
  - Explicitly states: *"Thay đổi cấu hình chỉ áp dụng cho các phiên mở mới. Các bàn đang mở phiên sẽ giữ nguyên chính sách hiện tại."*

---

## 3. Component & Design Specifications

| Surface | Component File | Key Accessibility & UX Highlights |
|---|---|---|
| Customer QR Entry | `CustomerQRContainer.tsx` | Resolves QR without flash of PIN form in `QR_QUICK`. Shows `TableLocationAuthCard` when location required. |
| QR Resolution | `QRResolutionStateView.tsx` | Informative empty, loading, table-in-use, and error states. High contrast emerald `#35977d` badges. |
| Customer Cart | `PreCheckoutReview.tsx` | Displays pre-checkout table lock notice. Disallows submission on 409 conflict. |
| Location Card | `TableLocationAuthCard.tsx` | Touch target >= 44px, `role="region"`, `aria-live="polite"`, fallback to PIN button. |
| Owner Settlement | `TableBillSettlementSheet.tsx` | Confirm release dialog, prevents premature table recycling before settlement. |
| Owner Settings | `TableOrderingModeCard.tsx` | Mode selection with audit reason, remote QR risk acknowledgment, version conflict recovery. |

---

## 4. Verification Summary

- **TypeScript Typecheck:** `npm run typecheck` PASS (0 errors).
- **ESLint Cleanliness:** `npm run lint` PASS (0 warnings, 0 errors).
- **Unit & Component Suites:** 41 test files, 414 tests green (`vitest run`).
- **Real Browser Acceptance Suite:** 16/16 cases green (`i02-browser-acceptance.mjs`).
