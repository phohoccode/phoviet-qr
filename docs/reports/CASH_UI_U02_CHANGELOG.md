# CASH_UI_U02_CHANGELOG — Chi tiết thay đổi Giao diện người dùng

**Dự án:** Phở Việt QR Ordering  
**Nhiệm vụ:** U02 — Khôi phục UI cũ, thay nút đặt hộ bằng lựa chọn tiền mặt trong checkout và xác nhận tại chi tiết đơn  
**Ngày:** 2026-10-30  
**Tác giả:** Gemini (UI Lead)

---

## 1. Tóm tắt nhanh
- **Loại bỏ UI sai:** Xóa hoàn toàn nút "Đặt hộ Mang đi · Tiền mặt" ở Dashboard và toàn bộ màn hình đặt hộ độc lập `OwnerCashOrdering`.
- **Khôi phục Giỏ hàng:** Trả `CartSheet` và `PreCheckoutReview` về luồng giỏ hàng chuẩn dành riêng cho khách hàng.
- **Bổ sung Tiền mặt vào Drawer:** Tại drawer `TakeawayPaymentView`, thêm lựa chọn "Thanh toán tiền mặt tại quầy". Khách gửi yêu cầu lên server, nhận thông báo chờ chủ quán xác nhận tiền mặt. Khách không có quyền tự thanh toán.
- **Thêm Xác nhận tại Panel chi tiết đơn:** Thêm CTA "Xác nhận đã nhận tiền mặt" vào `OrderDetailPanel` khi xem đơn Mang đi ở tab Thanh toán (`exceptions`). Hộp thoại xác nhận `TakeawayCashConfirmDialog` chống bấm nhầm và hiển thị rõ tổng tiền.
- **Tự động chuyển tiếp:** Khi chủ quán xác nhận trên server, drawer của khách nhận cập nhật qua realtime/snapshot và chuyển mượt mà sang giao diện xem đơn / biên nhận đã thanh toán sẵn có.

---

## 2. Chi tiết theo từng file

### 2.1. File đã xóa hoàn toàn (Removed Files)
1. `src/components/owner/orders/OwnerCashOrdering.tsx`:
   - Xóa toàn bộ file (134 dòng). File này chứa UI chọn món và đặt hộ riêng của chủ quán từ nhánh H01 cũ.
2. `src/components/owner/orders/use-owner-cash-checkout.ts`:
   - Xóa toàn bộ file (194 dòng). File này chứa logic `localStorage` và API quote/create cho luồng đặt hộ cũ.

### 2.2. File khôi phục nguyên bản (Restored Files)
1. `src/components/customer/cart/CartSheet.tsx`:
   - Gỡ bỏ các prop ngoại lai `checkout`, `ownerCash`, `onBeforeReview`.
   - Khôi phục hook nội bộ `useDineInCheckout` độc lập, loại bỏ khả năng inject mock checkout từ bên ngoài.
2. `src/components/customer/cart/PreCheckoutReview.tsx`:
   - Gỡ bỏ prop `ownerCash`.
   - Gỡ bỏ câu điều kiện ternary `ownerCash ? ... : ...` trong các cảnh báo và nút bấm.
   - Gỡ bỏ nút "Đã nhận tiền mặt · Xác nhận đơn" (vốn bị cấy vào màn hình khách trong lần phát triển trước).

### 2.3. File sửa đổi (Modified Files)
1. `src/app/(owner)/dashboard/page.tsx`:
   - Gỡ bỏ prop `ownerCashEnabled={process.env.OWNER_TAKEAWAY_CASH_ENABLED === 'true'}` truyền vào `<OwnerShell>`.
2. `src/components/owner/OwnerShell.tsx`:
   - Gỡ bỏ khai báo `ownerCashEnabled?: boolean` trong interface `OwnerShellProps`.
   - Gỡ bỏ prop `ownerCashEnabled` trong component `OwnerShell` và khi mount `<OwnerOrdersView>`.
3. `src/components/owner/orders/OwnerOrdersView.tsx`:
   - Gỡ bỏ import `OwnerCashOrdering` và `menuRequest`.
   - Gỡ bỏ state `cashMenu` và `openingCash`.
   - Gỡ bỏ khối render có điều kiện `if (cashMenu) return <OwnerCashOrdering ... />`.
   - Gỡ bỏ nút bấm JSX `<button>Đặt hộ Mang đi · Tiền mặt</button>` trên đầu `QueueHeader`.
   - Import và tích hợp `TakeawayCashConfirmDialog`.
   - Nhận `cashConfirmingOrder`, `setCashConfirmingOrder`, `handleOpenCashConfirm`, `handleConfirmCashPayment` từ `useOwnerOrderActions`.
   - Truyền `onOpenCashConfirm={handleOpenCashConfirm}` vào cả 2 thể hiện của `OrderDetailPanel` (cột desktop và sheet mobile).
4. `src/components/owner/orders/use-owner-order-actions.ts`:
   - Import `confirmOwnerCashPayment` từ `@/features/owner/api-client`.
   - Thêm state `cashConfirmingOrder`.
   - Bổ sung hàm `handleOpenCashConfirm(order)`.
   - Bổ sung hàm `handleConfirmCashPayment(order, requestId)`: gọi API `confirmOwnerCashPayment`, quản lý thông báo Toast, refetch danh sách qua `loadOrders(false)` khi thành công, và dịch các mã lỗi (409 `PAYMENT_REVIEW_REQUIRED`, 401/403, 500) thành thông báo thân thiện.
5. `src/components/owner/orders/OrderDetailPanel.tsx`:
   - Import `Banknote` từ `lucide-react`.
   - Bổ sung prop `onOpenCashConfirm?: (order: OrderDetail) => void` vào `OrderDetailPanelProps`.
   - Cập nhật nhãn trạng thái dòng thông tin: hiển thị "Đã thanh toán Tiền mặt" nếu `paymentMethod === 'cash'`, hoặc "Yêu cầu trả tiền mặt" nếu khách đã chọn tiền mặt.
   - Trong khối `order.status === "pending_payment"`:
     + Tiêu đề chuyển động: "Khách yêu cầu thanh toán tiền mặt" (nếu có yêu cầu) hoặc "Đang chờ khách thanh toán VietQR".
     + Nút CTA: `Xác nhận đã nhận tiền mặt` (chỉ hiển thị cho đơn `takeaway` và `canConfirmCash !== false`).
6. `src/components/owner/orders/OrderQueueCard.tsx`:
   - Thêm badge `[Tiền mặt]` màu emerald bên cạnh badge `[Mang đi]` khi `order.cashPaymentRequested === true`.
7. `src/features/owner/api-client.ts`:
   - Thêm hàm client `confirmOwnerCashPayment`:
     ```ts
     export const confirmOwnerCashPayment = (
       orderId: string,
       input: { requestId: string; receivedConfirmed: true }
     ): Promise<OrderDetail> =>
       menuRequest(`/api/owner/orders/${encodeURIComponent(orderId)}/confirm-cash-payment`, "POST", input);
     ```
8. `src/features/orders/api-client.ts`:
   - Thêm hàm client `requestTakeawayCashPayment`:
     ```ts
     export const requestTakeawayCashPayment = (
       orderId: string,
       input: { requestId: string },
       signal?: AbortSignal
     ): Promise<OrderDetail> =>
       menuRequest(`/api/public/orders/${encodeURIComponent(orderId)}/request-cash-payment`, "POST", input, signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000));
     ```
9. `src/components/customer/payment/types.ts`:
   - Bổ sung `isCashWaiting?: boolean` vào `PaymentStatusPanelProps`.
10. `src/components/customer/payment/PaymentStatusPanel.tsx`:
    - Tiếp nhận prop `isCashWaiting`.
    - Khi `status === "pending_payment"` và `isCashWaiting === true`:
      Hiển thị giao diện màu xanh emerald, badge "Tiền mặt", tiêu đề "Đang chờ thanh toán", phụ đề "Chờ chủ quán xác nhận đã nhận tiền mặt", và nội dung: *"Vui lòng thanh toán trực tiếp cho chủ quán. Đơn sẽ được xác nhận sau khi chủ quán nhận đủ tiền mặt."*
    - Khôi phục xử lý `retryLabel` và `isRetrying` cho `case "expired"`.
11. `src/components/customer/payment/TakeawayPaymentView.tsx`:
    - Quản lý trạng thái `paymentMode` ('payos' | 'cash') dẫn xuất từ `isCashRequested` hoặc thao tác chuyển đổi của khách.
    - Thêm hàm `handleRequestCash` gọi API `requestTakeawayCashPayment` với UUID ngẫu nhiên.
    - Khi `paymentMode === 'cash'`: hiển thị thẻ hướng dẫn nộp tiền mặt tại quầy (tổng tiền, 3 bước hướng dẫn, nút quay lại VietQR). Nút đáy đổi thành *"Tôi đã gửi tiền mặt / Kiểm tra trạng thái"*.
    - Khi `paymentMode === 'payos'`: giữ nguyên mã QR VietQR và bổ sung thẻ phụ "Thanh toán tiền mặt tại quầy" với nút "Chọn tiền mặt".
    - Bổ sung `useEffect` tự động kích hoạt `onTrackOrder` sau 1.5 giây khi `activeStatus === 'paid'`.

### 2.4. File mới tạo (Created Files)
1. `src/components/owner/orders/TakeawayCashConfirmDialog.tsx`:
   - Dialog xác nhận thu tiền mặt:
     + Tiêu đề: "Xác nhận đã nhận tiền mặt".
     + Câu hỏi chống bấm nhầm: *"Xác nhận đã thu đủ {amount} tiền mặt cho đơn #{code}?"*.
     + Hai nút: "Hủy" và "Xác nhận đã nhận tiền mặt".
     + Xử lý loading spinner, vô hiệu hóa click đúp, giữ nguyên `requestId` qua các lần thử lại lỗi mạng/500, bẫy phím Escape và hỗ trợ accessibility `role="dialog"`.
2. `tests/ui/customer/cash-ui-u02.test.ts`:
   - Bộ kiểm thử tự động Vitest gồm 11 tests kiểm tra toàn diện 4 nhóm nghiệp vụ U02.

