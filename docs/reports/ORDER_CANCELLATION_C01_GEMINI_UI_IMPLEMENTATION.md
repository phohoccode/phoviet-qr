# BÁO CÁO TRIỂN KHAI GIAO DIỆN HỦY ĐƠN HÀNG TẠI BÀN — C01 (GEMINI UI)

**Dự án:** Phở Việt QR Ordering  
**Sprint / Gói tính năng:** C01 — Owner UI for Dine-in Unpaid Order Cancellation  
**Vai trò:** Gemini (Chuyên trách UI, Interaction, Dialog/Drawer, Accessibility & UI Tests)  
**Phối hợp:** Codex (Chuyên trách Backend DB/RPC, API Route `POST /api/owner/orders/:id/cancel` & Data Tests)  
**Tài liệu Handoff tham chiếu:** `docs/handoffs/ORDER_CANCELLATION_C01_API_CONTRACT.md` (Locked v1)  
**Ngày hoàn thành:** 31/10/2026  

---

## 1. Mục tiêu và Quyết định Thiết kế UI

Bổ sung tính năng **Hủy đơn hàng** và luồng xác nhận có lý do bắt buộc trong bảng chi tiết đơn hàng Tại bàn (`dine_in`) chưa thanh toán ở các trạng thái:
- `accepted` (Chờ làm)
- `preparing` (Đang làm)
- `ready` (Sẵn sàng)

### Các nguyên tắc giao diện cốt lõi:
1. **Phân cấp thị giác rõ ràng (Visual Hierarchy):**
   - Giữ nguyên các CTA vận hành chính: `Đã làm xong (Chuyển sang Sẵn sàng)` hoặc `Đã phục vụ ra bàn (Hoàn thành)`.
   - Nút `Hủy đơn` được bố trí dưới dạng secondary/destructive action với viền đỏ nhẹ (`border-[#FECDCA] text-[#D92D20] bg-white hover:bg-[#FEF3F2]`).
   - Khoảng cách phím bấm và độ cao chạm tối thiểu trên mobile đạt chuẩn accessibility: `min-h-[44px]`.
2. **Tuân thủ phân quyền Server (Server-Authoritative Eligibility):**
   - Chỉ hiển thị nút khi `resolveOrderCancellationEligibility(order).canCancel === true`.
   - Tuyệt đối không cho phép hủy với: đơn Mang đi (`takeaway`), đơn đã thanh toán (`paymentStatus === 'paid'`), đơn đã hoàn tất (`completed`), đơn đã hủy (`cancelled`), phiên bàn đã thanh toán/chốt, hoặc khi đơn bị khóa đối soát tài chính (`PAYMENT_REVIEW_REQUIRED`).
3. **Cảnh báo đặc biệt chống hủy nhầm (Double Guard):**
   - Trạng thái `preparing`: Cảnh báo nguy cơ hao hụt nguyên liệu chế biến. Bắt buộc tích chọn checkbox xác nhận mới mở khóa nút submit.
   - Trạng thái `ready`: Cảnh báo món đã nấu xong. Bắt buộc kiểm tra với bếp và thu hồi phần ăn trước khi hủy.
4. **Trải nghiệm Responsive Mobile & Desktop:**
   - Trên Desktop (>=1024px): Hiển thị modal dialog căn giữa màn hình (`sm:max-w-lg sm:rounded-2xl sm:animate-dialog-card-in`).
   - Trên Mobile (<1024px): Chuyển thành bottom drawer / sheet trượt từ đáy màn hình (`rounded-t-3xl animate-sheet-slide-up max-h-[92dvh] overflow-y-auto`).
   - Bàn phím: Hỗ trợ phím Escape, bẫy focus (focus trap) vào header/nút đóng, và trả focus khi đóng.

---

## 2. Chi tiết các tệp mã nguồn triển khai

| Tệp mã nguồn | Vai trò | Nội dung chi tiết |
| :--- | :--- | :--- |
| [`order-cancellation-types.ts`](file:///e:/Project/QR-Ordering-PV/src/components/owner/orders/order-cancellation-types.ts) | Contract Types & Adapter | Định nghĩa enum lý do `OrderCancellationReason`, nhãn tiếng Việt `CANCELLATION_REASON_LABELS`, hàm `resolveOrderCancellationEligibility`, hàm `cancelOwnerOrder` và mapper lỗi `formatCancellationErrorMessage`. |
| [`DineInCancelOrderDialog.tsx`](file:///e:/Project/QR-Ordering-PV/src/components/owner/orders/DineInCancelOrderDialog.tsx) | Responsive Dialog/Drawer Component | Hộp thoại xác nhận hủy đơn: card tóm tắt bàn/món/tiền, banner cảnh báo chế biến/sẵn sàng kèm checkbox, radio group chọn lý do, ô nhập ghi chú (bắt buộc khi chọn "Lý do khác", tối đa 500 ký tự), banner hiển thị lỗi server, nút submit có loading spinner và giữ nguyên `requestId` khi retry mạng. |
| [`OrderDetailPanel.tsx`](file:///e:/Project/QR-Ordering-PV/src/components/owner/orders/OrderDetailPanel.tsx) | Presentation Component | Thêm prop `onOpenCancel`. Hiển thị nút `Hủy đơn` hợp lệ theo từng trạng thái. Khi xem đơn đã hủy (`cancelled`), hiển thị khối audit log lý do hủy, ghi chú, và thời gian hủy nếu có bản ghi kiểm toán. |
| [`use-owner-order-actions.ts`](file:///e:/Project/QR-Ordering-PV/src/components/owner/orders/use-owner-order-actions.ts) | UI Action Hook | Quản lý state `cancellingOrder`, `handleOpenCancelOrder`, `handleConfirmCancelOrder`. Gọi endpoint C01, hiển thị toast tiếng Việt, đóng modal và revalidate danh sách qua P02 sync. |
| [`OwnerOrdersView.tsx`](file:///e:/Project/QR-Ordering-PV/src/components/owner/orders/OwnerOrdersView.tsx) | View Container | Kết nối `onOpenCancel` vào cả 2 instance của `OrderDetailPanel` (Desktop + Mobile Sheet), gắn `DineInCancelOrderDialog` vào layout dashboard. |
| [`dine-in-order-cancellation.test.ts`](file:///e:/Project/QR-Ordering-PV/tests/ui/owner/dine-in-order-cancellation.test.ts) | UI Test Suite | 18 bài kiểm tra tự động bao phủ phân quyền, render UI, cảnh báo chế biến, chọn lý do, ghi chú, và chuyển đổi mã lỗi. |

---

## 3. Lý do Hủy đơn & Ràng buộc Biểu mẫu (Form Validation)

1. **5 Lý do hủy chuẩn hóa:**
   - `CUSTOMER_REQUEST`: *Khách yêu cầu hủy*
   - `ORDER_MISTAKE`: *Nhân viên / Khách đặt nhầm*
   - `OUT_OF_STOCK`: *Hết nguyên liệu món*
   - `UNABLE_TO_SERVE`: *Không thể phục vụ*
   - `OTHER`: *Lý do khác*
2. **Quy tắc kiểm tra hợp lệ (Validation Rules):**
   - Luôn bắt buộc phải chọn 1 trong 5 lý do trên.
   - Khi chọn `OTHER`: Ô ghi chú chi tiết (`note`) là **BẮT BUỘC**, không được để trống hoặc chỉ chứa khoảng trắng; giới hạn tối đa 500 ký tự (có bộ đếm trực quan `X/500`).
   - Khi đơn ở trạng thái `preparing` hoặc `ready`: Checkbox cam kết đã kiểm tra thực tế là **BẮT BUỘC**.
   - Nút `Xác nhận hủy đơn` tự động khóa (`disabled`) nếu bất kỳ điều kiện nào ở trên chưa thỏa mãn.

---

## 4. Bảo toàn tích hợp phân trang P02 & Đồng bộ dữ liệu

- **Không tự ý sửa trạng thái client trước khi server xác nhận:** Không áp dụng optimistic update giả mạo. Chỉ sau khi server trả về mã 200, UI mới đóng modal và gọi `loadOrders(false)` để revalidate danh sách.
- **P02 Sync Preservation:** Đơn hàng bị hủy sẽ tự động được gỡ khỏi tab Hàng đợi (`queue`) và xuất hiện trong tab Lịch sử (`history`) theo đúng thứ tự thời gian tạo. Cửa sổ phân trang 100–150 phần tử đã tải được bảo toàn nguyên vẹn, không bị reset về 50 đơn.
- **Idempotency & Replay:** Mỗi lượt mở hộp thoại khởi tạo một `requestId` (UUID) duy nhất. Nếu gặp sự cố mạng hoặc lỗi timeout 500, `requestId` được giữ nguyên để lần bấm thử lại tiếp theo không gây trùng lặp bản ghi trên máy chủ.

