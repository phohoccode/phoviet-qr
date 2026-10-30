# CASH_UI_U02_QA — Báo cáo Kiểm thử Nghiệm thu Giao diện U02

**Dự án:** Phở Việt QR Ordering  
**Nhiệm vụ:** U02 — Khôi phục UI cũ, thay nút đặt hộ bằng lựa chọn tiền mặt trong checkout và xác nhận tại chi tiết đơn  
**Thời gian thực hiện:** 2026-10-30  
**Người thực hiện:** Gemini (UI Lead)

---

## 1. Kịch bản kiểm thử & Ma trận nghiệm thu

| Mã | Kịch bản kiểm thử | Kỳ vọng | Kết quả | Bằng chứng |
|---|---|---|---|---|
| **TC-01** | Kiểm tra giao diện Dashboard Chủ quán (Ảnh 1) | Nút "Đặt hộ Mang đi · Tiền mặt" biến mất hoàn toàn. Không còn entrypoint nào mở form đặt hộ. Giữ nguyên nav, header, bộ đếm, bộ lọc. | **PASS** | `tests/ui/customer/cash-ui-u02.test.ts` (Test 1) |
| **TC-02** | Khách tạo đơn Mang đi → mở Drawer thanh toán (Ảnh 2) | Hiển thị song song phương thức VietQR và thẻ lựa chọn "Thanh toán tiền mặt tại quầy". Mã VietQR, bộ đếm ngược hoạt động bình thường. | **PASS** | `tests/ui/customer/cash-ui-u02.test.ts` (Test 2) |
| **TC-03** | Khách bấm chọn "Thanh toán tiền mặt tại quầy" | UI chuyển sang trạng thái trung gian: *"Vui lòng thanh toán trực tiếp cho chủ quán. Đơn sẽ được xác nhận sau khi chủ quán nhận đủ tiền mặt."* Có chỉ báo đang chờ, không tuyên bố đã trả tiền. | **PASS** | `tests/ui/customer/cash-ui-u02.test.ts` (Test 3) |
| **TC-04** | Kiểm tra quyền hạn của khách (PAID Guard) | Khách KHÔNG có nút "Đã nhận tiền mặt" hay bất kỳ cách nào tự đánh dấu đơn thành PAID. Nút bấm chỉ là kiểm tra trạng thái từ server. | **PASS** | `tests/ui/customer/cash-ui-u02.test.ts` (Test 4) |
| **TC-05** | Khách quay lại VietQR khi chưa trả tiền | Khách có thể bấm "← Quay lại thanh toán bằng VietQR" để xem lại mã QR nếu intent chưa hết hạn. Không tạo đơn mới. | **PASS** | `TakeawayPaymentView.tsx` render logic & `cash-ui-u02.test.ts` |
| **TC-06** | Chủ quán xem đơn Chờ thanh toán (Ảnh 3) | Panel bên phải hiển thị thông tin đơn, tổng tiền và nút CTA "Xác nhận đã nhận tiền mặt" cho đơn Mang đi. Hiển thị thông báo nếu khách đã gửi yêu cầu tiền mặt. | **PASS** | `tests/ui/customer/cash-ui-u02.test.ts` (Test 6, 7) |
| **TC-07** | Hộp thoại xác nhận tiền mặt (Chống bấm nhầm) | Mở modal nêu rõ: *"Xác nhận đã thu đủ {amount} tiền mặt cho đơn #{code}?"* Có 2 nút Hủy và Xác nhận đã nhận tiền mặt. Có phím Escape, backdrop click. | **PASS** | `tests/ui/customer/cash-ui-u02.test.ts` (Test 9, 10) |
| **TC-08** | Chủ quán xác nhận thành công | Gọi API `POST /api/owner/orders/:id/confirm-cash-payment` thành công. Cập nhật trạng thái đơn, nhãn hiển thị "Đã thanh toán Tiền mặt", cập nhật badge danh sách và đếm số lượng. | **PASS** | `use-owner-order-actions.ts` & `OrderDetailPanel.tsx` |
| **TC-09** | Khách đang mở drawer nhận trạng thái PAID | Realtime/snapshot tự động cập nhật, hiển thị "Đã nhận thanh toán thành công!" kèm số phiếu FIFO `#015` và chuyển sang màn hình theo dõi tiến độ sẵn có. | **PASS** | `tests/ui/customer/cash-ui-u02.test.ts` (Test 5) & `TakeawayPaymentView.tsx` |
| **TC-10** | Luồng VietQR / payOS cũ | Giữ nguyên 100% đường đi VietQR cũ. Thanh toán ngân hàng tự động qua webhook không bị ảnh hưởng. | **PASS** | `p4-g01-takeaway-payment.test.ts` (23 tests passed) |
| **TC-11** | Chống nhấp đúp & Xử lý mất mạng/lũy đẳng | Nút xác nhận bị khóa và hiển thị spinner trong lúc gửi request. Giữ nguyên UUID `requestId` khi timeout hoặc mạng chập chờn để retry an toàn. | **PASS** | `TakeawayCashConfirmDialog.tsx` & `use-owner-order-actions.ts` |
| **TC-12** | Đơn cần đối soát (409 PAYMENT_REVIEW_REQUIRED) | Không cho phép xác nhận tiền mặt bừa bãi khi cổng ngân hàng đang xử lý hoặc có tranh chấp. Hiển thị cảnh báo đối soát rõ ràng. | **PASS** | `tests/auth/takeaway-cash-b02.test.ts` & `use-owner-order-actions.ts` |

---

## 2. Kết quả Chạy Kiểm thử Tự động (Automated Verification)

### 2.1. Kiểm thử Giao diện (Vitest UI Suites)
```bash
npx vitest run tests/ui/customer/cash-ui-u02.test.ts tests/ui/customer/p4-g01-takeaway-payment.test.ts tests/ui/customer/p4-g04-takeaway-full-flow-qa.test.ts --config tests/ui/vitest.config.mts
```
- **Kết quả:** `3 passed (3)`
- **Số lượng tests:** `54 passed (54)`
- **Thời gian chạy:** 795ms

### 2.2. Kiểm thử Quyền truy cập & Backend Integration (Vitest Auth Suites)
```bash
npx vitest run tests/auth/takeaway-cash-b02.test.ts tests/auth/takeaway-cash-gateway-b02.test.ts --config tests/auth/vitest.config.mts
```
- **Kết quả:** `2 passed (2)`
- **Số lượng tests:** `14 passed (14)`

### 2.3. Kiểm tra cú pháp & Chuẩn Code (Lint)
```bash
npm run lint
```
- **Lệnh thực thi:** `eslint . --max-warnings=0`
- **Kết quả:** `Exit code 0` (0 lỗi, 0 cảnh báo). Đã xử lý tuân thủ quy tắc React 19 `react-hooks/set-state-in-effect`.

### 2.4. Kiểm tra Kiểu dữ liệu TypeScript (Typecheck)
```bash
npm run typecheck
```
- **Lệnh thực thi:** `next typegen && tsc --noEmit`
- **Kết quả:** `Exit code 0` (0 lỗi type).

### 2.5. Kiểm tra Đóng gói Production (Next.js Build)
```bash
npm run build
```
- **Kết quả:** `Compiled successfully`
- Tất cả 29 routes tĩnh và động biên dịch thành công mà không có lỗi.

---

## 3. Đối chiếu Before — After theo 3 Ảnh tham chiếu

### Ảnh 1: Dashboard Chủ quán → Đơn hàng
- **Before:** Trên đầu danh sách đơn có nút xanh `Đặt hộ Mang đi · Tiền mặt`. Bấm vào sẽ mở màn hình đặt hộ POS riêng của chủ quán.
- **After:** Nút xanh này đã bị loại bỏ hoàn toàn. Màn hình hiển thị đúng `QueueHeader` chuẩn: thanh tabs Đơn hàng · Bàn · Menu · Báo cáo · Cài đặt, bộ đếm Chờ / Đang làm / Sẵn sàng, công tắc âm thanh tiếng Việt và nút Làm mới.

### Ảnh 2: Bottom Drawer Thanh toán VietQR của khách mang đi
- **Before:** Chỉ có duy nhất thanh toán VietQR qua mã QR ngân hàng.
- **After:**
  - Trong chế độ mặc định: Bên dưới mã QR bổ sung thẻ thanh toán tiền mặt với nút `"Chọn tiền mặt"`.
  - Khi khách chọn tiền mặt: Giao diện chuyển sang thẻ tiền mặt chuyên biệt, hiển thị thông báo:
    *"Vui lòng thanh toán trực tiếp cho chủ quán. Đơn sẽ được xác nhận sau khi chủ quán nhận đủ tiền mặt."*
    kèm tổng tiền, mã đơn, 3 bước nộp tiền và nút chuyển lại VietQR.
  - Tuyệt đối không có nút cho khách tự bấm PAID.
  - Khi chủ quán xác nhận trên hệ thống, drawer tự động nhận tín hiệu và chuyển sang view thành công có số ticket FIFO.

### Ảnh 3: Dashboard → Đơn hàng → tab Thanh toán / Panel chi tiết
- **Before:** Chọn một đơn Mang đi ở trạng thái `Chờ thanh toán`, panel bên phải chỉ hiển thị thông báo *"Đang chờ khách thanh toán VietQR"*. Không có nút xử lý tiền mặt.
- **After:**
  - Trong box chờ thanh toán, bổ sung nút CTA: `Xác nhận đã nhận tiền mặt` với biểu tượng tiền mặt và màu xanh thương hiệu `#1D725E`.
  - Nếu khách đã chọn tiền mặt trên thiết bị của họ, tiêu đề box đổi thành *"Khách yêu cầu thanh toán tiền mặt"* và card trong danh sách có badge `[Tiền mặt]`.
  - Bấm nút mở dialog xác nhận chống bấm nhầm: *"Xác nhận đã thu đủ {amount} tiền mặt cho đơn #{code}?"*.
  - Khi xác nhận thành công, đơn chuyển sang trạng thái đã nhận tiền mặt và vào hàng đợi bếp.

---

## 4. Bảng Kết luận Nghiệm thu (PASS/FAIL Summary)

| Tiêu chí nghiệm thu | Trạng thái | Ghi chú |
|---|:---:|---|
| **Old owner-assisted UI removed** | **PASS** | Nút "Đặt hộ Mang đi · Tiền mặt" và các component/hook đặt hộ đã bị xóa hoàn toàn. |
| **Cash option on guest drawer** | **PASS** | Bổ sung thẻ lựa chọn tiền mặt, trạng thái chờ trung gian rõ ràng, khách không thể tự xác nhận. |
| **Owner confirmation in right panel** | **PASS** | Nút CTA xác nhận và dialog chống bấm nhầm đã được tích hợp đúng panel bên phải ở tab Thanh toán. |
| **Guest transitions to existing paid order view** | **PASS** | Tái sử dụng 100% flow snapshot/polling và view receipt/progress stepper sẵn có. |
| **PayOS unchanged** | **PASS** | Luồng VietQR payOS tự động giữ nguyên 100%, không bị ảnh hưởng bởi tùy chọn tiền mặt. |
| **Visual consistency** | **PASS** | Giữ đồng bộ màu sắc thương hiệu `#1D725E`, typography Be Vietnam Pro, spacing, bo góc và hiệu ứng chuyển động. |
| **No backend files modified** | **PASS** | Chỉ sửa/tạo các file client component, CSS, UI hooks và client API adapters; không can thiệp server RPC/DB. |

