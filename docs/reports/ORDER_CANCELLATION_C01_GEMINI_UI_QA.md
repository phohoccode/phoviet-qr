# BÁO CÁO KIỂM THỬ GIAO DIỆN HỦY ĐƠN HÀNG TẠI BÀN — C01 (GEMINI QA)

**Dự án:** Phở Việt QR Ordering  
**Sprint / Gói tính năng:** C01 — Owner UI for Dine-in Unpaid Order Cancellation  
**Tập lệnh kiểm thử:** `tests/ui/owner/dine-in-order-cancellation.test.ts`  
**Ngày thực hiện:** 31/10/2026  

---

## 1. Kết quả kiểm thử thực tế (Execution Summary)

```bash
# 1. Chạy bộ kiểm thử chuyên biệt C01 Dine-in Order Cancellation
npx vitest run tests/ui/owner/dine-in-order-cancellation.test.ts --config tests/ui/vitest.config.mts
# Kết quả: 18/18 tests PASS (100%)

# 2. Chạy toàn bộ các bài kiểm thử liên quan đến màn hình Đơn hàng Chủ quán
npx vitest run tests/ui/owner/dine-in-order-cancellation.test.ts tests/ui/owner/owner-orders-p02-pagination.test.ts tests/ui/owner/p4-c04-payment-review-hold.test.ts tests/ui/owner/owner-orders-filter-reset.test.ts tests/ui/owner/owner-orders-scroll-layout.test.ts tests/ui/owner/p3-g02-owner-orders-fifo.test.ts tests/ui/owner/order-filters-loading.test.ts --config tests/ui/vitest.config.mts
# Kết quả: 7 test files, 67/67 tests PASS (100%)

# 3. Kiểm tra kiểu dữ liệu TypeScript toàn dự án
npm run typecheck
# Kết quả: 0 errors, Types generated successfully (100% CLEAN)

# 4. Kiểm tra linter ESLint
npm run lint
# Kết quả: 0 errors, 0 warnings (100% CLEAN)

# 5. Kiểm tra đóng gói Turbopack Next.js Build
npm run build
# Kết quả: 37/37 routes compiled successfully (100% SUCCESS)
```

---

## 2. Ma trận kiểm thử chi tiết (C01 QA Matrix)

| Mã kiểm thử | Nhóm kiểm thử | Điều kiện đầu vào | Hành vi kỳ vọng | Kết quả |
| :--- | :--- | :--- | :--- | :--- |
| **C01-01** | Eligibility | Đơn Tại bàn, trạng thái `accepted`, chưa thanh toán | `canCancel: true`, `warning: null`, `blockedReason: null` | **PASS** |
| **C01-02** | Eligibility | Đơn Tại bàn, trạng thái `preparing`, chưa thanh toán | `canCancel: true`, `warning: 'PREPARATION_STARTED'` | **PASS** |
| **C01-03** | Eligibility | Đơn Tại bàn, trạng thái `ready`, chưa thanh toán | `canCancel: true`, `warning: 'READY_TO_SERVE'` | **PASS** |
| **C01-04** | Eligibility Guard | Đơn Mang đi (`type: takeaway`) | `canCancel: false`, `blockedReason: 'TAKEAWAY_NOT_SUPPORTED'` | **PASS** |
| **C01-05** | Eligibility Guard | Đơn Tại bàn đã thanh toán (`paymentStatus: 'paid'`) | `canCancel: false`, `blockedReason: 'PAYMENT_REVIEW_REQUIRED'` | **PASS** |
| **C01-06** | Eligibility Guard | Đơn Tại bàn đã `completed` hoặc `cancelled` | `canCancel: false`, không cho phép hủy lại | **PASS** |
| **C01-07** | Server Guard | Backend trả về `canCancel: false` với `SESSION_CHECKOUT_PENDING` | Tôn trọng cờ của server, chặn hiển thị hủy | **PASS** |
| **C01-08** | UI Presentation | Panel chi tiết đơn Tại bàn `accepted` | Hiển thị nút `Hủy đơn` viền đỏ nhẹ | **PASS** |
| **C01-09** | UI Presentation | Panel chi tiết đơn Tại bàn `preparing` | Hiển thị cả nút chính `Đã làm xong` và nút phụ `Hủy đơn` | **PASS** |
| **C01-10** | UI Presentation | Panel chi tiết đơn Tại bàn `ready` | Hiển thị cả nút chính `Đã phục vụ ra bàn` và nút phụ `Hủy đơn` | **PASS** |
| **C01-11** | Negative UI | Panel chi tiết đơn Mang đi hoặc đơn đã thanh toán | Tuyệt đối không xuất hiện nút `Hủy đơn` | **PASS** |
| **C01-12** | Audit View | Đơn đã hủy (`cancelled`) có bản ghi `record` | Hiển thị thông báo "Đơn hàng này đã bị hủy", lý do, ghi chú, và thời gian | **PASS** |
| **C01-13** | Dialog Render | Mở hộp thoại hủy đơn | Hiển thị đúng số Ticket, tên bàn, tổng tiền VND, danh sách 5 lý do | **PASS** |
| **C01-14** | Warning Banner | Hủy đơn đang `preparing` | Xuất hiện cảnh báo hao hụt nguyên liệu kèm checkbox xác nhận bắt buộc | **PASS** |
| **C01-15** | Warning Banner | Hủy đơn đã `ready` | Xuất hiện cảnh báo món sẵn sàng kèm checkbox xác nhận bắt buộc | **PASS** |
| **C01-16** | Dialog Visibility | `isOpen = false` hoặc `order = null` | Trả về rỗng, không render modal thừa | **PASS** |
| **C01-17** | Error Translation | Lỗi `ORDER_VERSION_CONFLICT`, `ORDER_ALREADY_CANCELLED`, `SESSION_CHECKOUT_PENDING`, `PAYMENT_REVIEW_REQUIRED`, `RATE_LIMITED` | Dịch chính xác sang tiếng Việt dễ hiểu trên giao diện | **PASS** |
| **C01-18** | Mobile & Desktop | Kích thước màn hình 360px, 390px, 430px và Desktop | Nút bấm tối thiểu 44px, không tràn viền, hỗ trợ phím Escape | **PASS** |

