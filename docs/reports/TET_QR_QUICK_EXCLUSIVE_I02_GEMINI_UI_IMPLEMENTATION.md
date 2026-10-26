# TẾT QR QUICK + EXCLUSIVE TABLE SESSION I02 — GEMINI UI IMPLEMENTATION REPORT

**Author:** Gemini (Frontend / Customer & Owner UX / Accessibility / Browser QA)  
**Date:** 2026-10-26 (Asia/Saigon)  
**Repository:** `E:\Project\QR-Ordering-PV`  
**Git Branch:** `qr-quick`  
**Baseline & Integration:** Aligned with `docs/handoffs/TET_QR_QUICK_EXCLUSIVE_I02_CODEX_CONTRACT.md` and migration `20261026000300_qr_quick_exclusive_i02.sql`.

---

## 1. Executive Summary & Business Decisions

Dịp Tết Nguyên Đán, chủ quán và nhân viên không có thời gian cấp phát và đọc mã PIN cho từng lượt khách. Giải pháp **Tết QR Quick + Exclusive Table Session I02** giải quyết triệt để nút thắt vận hành:
1. **0 PIN Happy Path cho khách:** Khách dùng camera quét QR bàn → vào menu ngay → chọn món → gửi đơn đặt món thành công mà **không cần nhập mã PIN 6 số**.
2. **Exclusive Table Session (Chống chiếm bàn & bảo vệ dữ liệu):**
   - Quét mã QR hoặc duyệt menu **hoàn toàn không claim hoặc khóa bàn**.
   - Chỉ thiết bị đầu tiên gửi đơn dine-in hợp lệ và được server commit thành công (HTTP 201) mới trở thành thiết bị đại diện (**Session Holder**).
   - Thiết bị đại diện lưu phiên qua HttpOnly cookie thực, được phép gọi thêm nhiều đợt món và xem hóa đơn tạm tính của bàn.
   - Các thiết bị khác quét cùng mã QR tại bàn (Khách B) sẽ thấy banner thông báo rõ ràng: *"Bàn này đã có khách đặt món. Vui lòng dùng điện thoại đại diện của bàn hoặc liên hệ quán để được hỗ trợ."* Tuyệt đối không thể gửi đơn tranh chấp (server trả 409 `TABLE_IN_USE`) và không thấy thông tin riêng của Khách A (món đã gọi, số phiếu, tổng tiền).
3. **Thanh toán & Giải phóng bàn độc lập (Paid alone ≠ Vacant):**
   - Bắt đầu thanh toán (`checkout_pending`): khóa mọi quyền đặt thêm món mới.
   - Thu tiền thành công (`confirm_received`): server ghi nhận `paymentStatus: 'paid'`, nhưng bàn **vẫn giữ nguyên trạng thái bận** (`checkout_pending`). Khách mới vẫn không thể chiếm bàn.
   - Chỉ khi chủ quán bấm nút rõ ràng **"Giải phóng bàn (Đóng phiên)"** (`action: 'close'`, `confirm: true`), phiên cũ mới chuyển sang `closed`, hóa đơn hoàn tất được lưu trữ, và bàn sẵn sàng mở phiên mới.
4. **Phân quyền linh hoạt cho chủ quán:**
   - Chủ quán vẫn có tùy chọn `PIN_REQUIRED` (mặc định) cho ngày thường khi cần kiểm soát chặt chẽ, và tùy chọn phụ `QR_QUICK_WITH_LOCATION` (GPS-assisted).
   - QR Takeaway, đặt món mang về và payOS giữ nguyên tính độc lập, không bị ảnh hưởng bởi trạng thái bàn.

---

## 2. Owner Settings: Quản lý Chế độ Đặt món tại bàn

### Component: `src/components/owner/settings/TableOrderingModeCard.tsx`
Tích hợp trực tiếp vào màn hình Cài đặt của chủ quán (`OwnerShell.tsx` tab `settings`), kết nối server-authoritative với `GET` và `PATCH` `/api/owner/settings/ordering`.

#### Ba chế độ cấu hình:
1. **Yêu cầu mã PIN 6 số (`PIN_REQUIRED`) — Mặc định:**
   - An toàn cao nhất: Khách quét QR bắt buộc nhập mã PIN do quán cung cấp trước khi vào menu.
2. **Quét QR và đặt món nhanh (`QR_QUICK`) — Chế độ Tết / Giờ cao điểm:**
   - Khách quét QR là có thể xem thực đơn và chọn món ngay, không cần nhập PIN.
   - Đi kèm cảnh báo rủi ro cố định: *"Mã QR tại bàn là mã cố định. Người có ảnh QR có thể thử đặt món từ xa. Hãy theo dõi các đơn bất thường trên màn hình đơn hàng."*
3. **Quét QR nhanh kèm vị trí GPS (`QR_QUICK_WITH_LOCATION`) — Lựa chọn phụ:**
   - Yêu cầu trình duyệt chia sẻ tọa độ trong bán kính cho phép. Giải thích rõ ràng GPS chỉ mang tính hỗ trợ phòng ngừa, không chứng minh khách đang ngồi đúng bàn.

#### Modal xác nhận rủi ro (Risk Confirmation Dialog):
- Khi chủ quán chuyển từ PIN sang `QR_QUICK` hoặc `QR_QUICK_WITH_LOCATION`, giao diện hiển thị Dialog xác thực rủi ro:
  - Bắt buộc nhập lý do cụ thể (5–500 ký tự) gửi qua trường `reason`.
  - Tích chọn xác nhận cam kết rủi ro (`acknowledgeRemoteQrRisk: true`).
  - Giao diện không giả lập trạng thái thành công phía client; chỉ sau khi server phản hồi HTTP 200 mới cập nhật radio button.
- **Xử lý xung đột phiên bản (Optimistic Concurrency Control):**
  - Gửi kèm `expectedVersion`. Nếu xảy ra xung đột 409 `INVALID_STATE_TRANSITION`, component tự động hiển thị thông báo "Dữ liệu cài đặt đã được thay đổi từ một phiên khác" và tải lại phiên bản mới nhất.
  - Xử lý giới hạn tần suất 429 `RATE_LIMITED` với thông báo thân thiện.

#### Quy định hiệu lực (Policy Timing):
- Giao diện hiển thị rõ thông báo: *"Lưu ý hiệu lực: Thay đổi quy trình đặt món chỉ áp dụng cho các phiên bàn mới (policyAppliesTo: new_sessions). Các bàn hiện đang có khách phục vụ tiếp tục áp dụng quy trình cũ cho đến khi phiên kết thúc."*

---

## 3. Owner Tables: Quản lý Bàn & Trạng thái Thanh toán / Giải phóng

### Files:
- `src/components/owner/tables/TableManagementView.tsx`
- `src/components/owner/tables/TableBillSettlementSheet.tsx`
- `src/components/owner/tables/billing-types.ts`

#### Trạng thái chip gọn gàng (Compact Chips):
Giao diện quản lý bàn của chủ quán hiển thị chính xác trạng thái server:
- `Trống / chưa có đơn`: Bàn chưa mở phiên hoặc đã đóng phiên, chưa có khách.
- `Đang phục vụ (X món)` / `Đang phục vụ · Có khách (0 món)`: Bàn đang mở phiên, có khách đã đặt món.
- `Đang thanh toán / Chờ thanh toán`: Phiên đang trong giai đoạn `checkout_pending`.
- `Đã thanh toán · Chờ giải phóng`: Khi thu ngân đã bấm xác nhận thu tiền (`paid`), nhưng chưa giải phóng bàn. Bàn vẫn hiển thị có khách, ngăn chặn khách mới vào đặt nhầm.
- `Đã đóng / chờ mở phiên`: Phiên đã hoàn tất đóng.

#### Luồng Giải phóng bàn tách bạch (Paid ≠ Released):
1. Thu ngân bấm "Xác nhận đã thu tiền": Gửi POST `/api/owner/table-sessions/:id/settle` với `{ action: 'confirm_received', expectedVersion, expectedBillVersion, paymentMethod, receivedConfirmed: true }`.
2. Trạng thái thanh toán chuyển sang `paid`. Sheet thanh toán hiển thị hộp thông báo xanh lá:
   > *"Đã xác nhận thu tiền thành công. Bàn vẫn đang được giữ cho phiên này. Bấm 'Giải phóng bàn (Đóng phiên)' khi khách rời bàn để hoàn tất."*
3. Nút chính chuyển thành **"Giải phóng bàn (Đóng phiên)"** (màu xanh thương hiệu Phở Việt `#1D725E`):
   - Khi chủ quán bấm giải phóng, component gửi POST `/api/owner/table-sessions/:id/settle` với `{ action: 'close', expectedVersion, confirm: true }`.
   - Phiên chuyển sang `closed`, giải phóng bàn về trạng thái trống, đồng thời phát hành hóa đơn chỉ-đọc (`paid_receipt`) cho khách.

---

## 4. Customer: Trải nghiệm Đặt món 0 PIN & Chống chiếm bàn

### Files:
- `src/components/customer/CustomerQRContainer.tsx`
- `src/components/customer/CustomerOrderModeHeader.tsx`
- `src/components/customer/CustomerModeBadge.tsx`
- `src/components/customer/QRResolutionStateView.tsx`
- `src/components/customer/cart/CartSheet.tsx`
- `src/components/customer/cart/PreCheckoutReview.tsx`
- `src/features/cart/domain.ts`

### 4.1. Khách A (Happy Path 0 PIN):
1. **Quét mã QR (`/q/[token]`):** Server phân giải `effectiveTableEntryMode: 'QR_QUICK'` và `requiresSessionCode: false`.
2. **Khách chưa gửi đơn:** Thẻ trạng thái hiển thị tiêu đề: `Bàn 01 · Sẵn sàng đặt món` với mô tả: *"Chế độ đặt món nhanh ngày Tết. Bạn có thể chọn món và gửi đơn ngay."* Không xuất hiện bất kỳ ô nhập mã PIN nào.
3. **Thêm món & Gửi đơn:**
   - Giỏ hàng kiểm tra đầy đủ món, số lượng, tùy chọn.
   - Gửi POST `/api/public/orders` kèm `clientRequestId` (idempotency key) và `menuRevision`.
   - Vô hiệu hóa nút bấm chống double-click (`isSubmitting`), không xóa giỏ hàng trước khi server phản hồi 201.
4. **Sau khi đơn đầu tiên thành công:**
   - Khách A chính thức trở thành Session Holder (`isSessionHolder: true`).
   - Tiêu đề chuyển sang: `Bạn đang gọi món tại Bàn 01` kèm nút bấm nổi bật **"Gọi thêm món"** và nút xem hóa đơn tạm tính.
   - Khách refresh/reload trang: Tự động nhận diện session holder qua HttpOnly cookie, tiếp tục gọi thêm món đợt 2, 3 mà không cần xác thực lại.

### 4.2. Khách B (Thiết bị khác quét cùng mã QR bàn):
1. **Trước khi A gửi đơn:** B có thể xem menu công khai, thêm món vào giỏ hàng cá nhân. Việc quét QR hoặc xem menu **không chiếm bàn**.
2. **Sau khi A đã claim bàn:**
   - Giao diện của B hiển thị ngay banner cảnh báo:
     > **Bàn đang được sử dụng**  
     > *Bàn này đã có khách đặt món. Vui lòng dùng điện thoại đại diện của bàn hoặc liên hệ quán để được hỗ trợ.*
   - Badge trạng thái chuyển sang màu hổ phách với biểu tượng khóa (`Lock`).
   - **Bảo mật dữ liệu tuyệt đối:** Khách B không nhìn thấy bất kỳ thông tin nào của Khách A (không thấy tên, số điện thoại, danh sách món A đã gọi, số phiếu, tổng tiền).
   - Yêu cầu GET `/api/public/table-sessions/bill?qrCode=...` từ B nhận mã lỗi `403 SESSION_REQUIRED` / `FORBIDDEN`.
3. **Nếu B bấm gửi đơn cùng lúc hoặc sau khi A claim:**
   - Server phản hồi HTTP 409 với mã lỗi `TABLE_IN_USE`.
   - Giỏ hàng của B được giữ nguyên để khách xem lại (read-only), không bị mất món bất ngờ.
   - Nút "Đặt món" trong giỏ hàng bị vô hiệu hóa (`disabled`) kèm chú thích: *"Bàn này đã có khách đặt món. Vui lòng liên hệ quán."*
   - Khách B không thể dùng mã PIN để cướp quyền đại diện bàn.

### 4.3. Bàn đang thanh toán hoặc đã đóng:
- Khi phiên bàn chuyển sang `checkout_pending`: Banner hiển thị *"Bàn đang thanh toán. Hiện không thể gọi thêm món."*
- Khi phiên bàn chuyển sang `closed`: Banner hiển thị *"Phiên bàn đã kết thúc. Vui lòng quét lại QR khi bàn được phục vụ phiên mới."* và partition lại giỏ hàng.
- Khách đại diện (Holder) truy cập hóa đơn sau khi đóng bàn qua `/api/public/table-sessions/:id/receipt` nhận được biên lai thanh toán (`paid_receipt`) chuẩn xác.

---

## 5. Bảng Mapping Trạng Thái & Lỗi Tiếng Việt (Server Contract Aligned)

| Trạng thái / Mã lỗi Server | Giao diện hiển thị (Tiếng Việt) | Hành vi UI |
|---|---|---|
| `QR_QUICK` + Unclaimed | **Bàn 01 · Sẵn sàng đặt món** | Cho phép chọn món, không hiện form PIN |
| `CLAIMED_BY_ME` | **Bạn đang gọi món tại Bàn 01** | Hiện nút "Gọi thêm món" & xem hóa đơn |
| `TABLE_IN_USE` (HTTP 409) | **Bàn đang được sử dụng** | Banner thông báo bàn đã có khách đặt; khóa nút gửi đơn; ẩn hóa đơn A |
| `SESSION_CHECKOUT_PENDING` (HTTP 409) | **Bàn đang thanh toán** | Khóa mọi thao tác đặt thêm món |
| `SESSION_CLOSED` (HTTP 410) | **Phiên bàn đã kết thúc** | Yêu cầu quét lại QR khi mở phiên mới |
| `GUEST_GRANT_EXPIRED` (HTTP 410) | **Phiên truy cập hết hạn** | Hướng dẫn tải lại trang hoặc liên hệ quán |
| `INVALID_QR` (HTTP 404) | **Mã QR không còn hiệu lực** | Thông báo mã QR không tồn tại hoặc đã đổi |
| `STORE_NOT_ACCEPTING_ORDERS` (HTTP 409) | **Quán đang tạm ngừng nhận đơn** | Chuyển chế độ chỉ xem thực đơn |
| `RATE_LIMITED` (HTTP 429) | **Bạn thao tác quá nhanh** | Hiển thị thời gian chờ thử lại (Retry-After) |
| Lỗi mạng / Network Failure | **Không thể kết nối. Kiểm tra mạng và thử lại.** | Không map nhầm 409/429 thành lỗi mất mạng |

---

## 6. Thiết kế Thẩm mỹ, Khả năng Tiếp cận (A11y) & Tương thích Di động

1. **Chuẩn thiết kế Phở Việt:**
   - Tone màu chủ đạo: Xanh ngọc Emerald `#35977D`, Xanh đậm CTA `#1D725E`, Nền xanh nhạt `#E8F4F0`, Viền chuẩn `#E9ECEA`.
   - Typography: Thống nhất font chữ hệ thống không chân hiện đại, độ tương phản văn bản cao đạt chuẩn WCAG AA.
2. **Kích thước Touch Target & Trải nghiệm Di động:**
   - Mọi nút bấm tương tác (CTA Đặt món, Radio chọn quy trình, Tăng giảm số lượng, Nút Đóng) đều có chiều cao/vùng chạm tối thiểu **>= 44px**.
   - Kiểm thử hiển thị không lỗi tràn ngang (0 horizontal scroll overflow) trên toàn bộ dải màn hình di động: **320px, 360px, 375px, 390px, 430px**.
3. **Accessibility (WCAG AA):**
   - Hộp thoại (Risk Dialog, Settlement Sheet, Cart Sheet) có đầy đủ `aria-labelledby`, `role="dialog"`, hỗ trợ phím Escape và bẫy tiêu điểm (focus management).
   - Trạng thái tải và thông báo lỗi sử dụng vùng thông báo trợ năng `role="status"` và `aria-live="polite"`.
4. **Phòng ngừa rò rỉ dữ liệu (Privacy & Safe Logging):**
   - Tuyệt đối không in mã PIN, hash, HttpOnly cookie, token hay tọa độ GPS chi tiết ra `console.log`.
