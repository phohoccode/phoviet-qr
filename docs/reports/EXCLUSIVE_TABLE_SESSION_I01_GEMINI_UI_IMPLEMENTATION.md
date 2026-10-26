# EXCLUSIVE TABLE SESSION I01 — GEMINI UI IMPLEMENTATION REPORT

**Baseline:** `9c8f017` | **Branch:** `main` | **Execution Time:** 2026-10-26 Asia/Saigon  
**Scope:** Customer Table-in-Use UX · Same-Device Additional Orders · Owner Recovery UX · Client State Isolation  
**Contract Alignment:** `docs/handoffs/EXCLUSIVE_TABLE_SESSION_I01_CODEX_CONTRACT.md`  

---

## 1. Executive Summary

Triển khai hoàn tất toàn bộ các yêu cầu trình diễn UI (Presentation & State Machine) cho bài toán **Exclusive Table Session I01** theo đúng nguyên tắc phân quyền và bảo mật:
1. **Chưa chiếm bàn khi chưa có đơn đầu thành công:** Quét mã QR, xác minh PIN 6 số, GPS, xem menu hoặc chọn món vào giỏ hàng **tuyệt đối không chiếm bàn**. Hiển thị thông điệp chính sách sản phẩm minh bạch: *"Bàn sẽ được giữ cho bạn sau khi đơn đầu tiên được xác nhận."* Không tạo cờ giữ chỗ giả (no fake reservation badge).
2. **Quyền gọi thêm nhiều đợt cùng thiết bị (Same-Device Additional Orders):** Thiết bị đại diện (holder) đã được máy chủ xác nhận đơn DINE-IN đầu tiên giữ quyền đặt thêm nhiều đợt món tiếp theo cho đến khi chủ quán chốt thanh toán (`checkout_pending`).
3. **Xử lý xung đột lịch sự (Dedicated Conflict UX):** Khách B (hoặc thiết bị đến sau) khi gặp phản hồi HTTP 409 `TABLE_IN_USE` nhận trạng thái chuyên biệt *"Bàn đang được sử dụng"*, giải thích rõ ràng kèm CTA *"Xem lại giỏ hàng (chỉ xem)"* và *"Nhờ quán hỗ trợ"*. Nút submit bị vô hiệu hóa với nhãn *"Bàn đang có khách đặt món"*, không làm mất giỏ hàng đột ngột, không tự động retry vô hạn.
4. **Bảo vệ quyền riêng tư tuyệt đối (Strict Privacy Isolation):** Phân vùng dữ liệu bộ nhớ đệm (`active-order-storage`) chặt chẽ theo từng cặp `(qrCode, expectedSessionId)`. Khách B hoặc khách lạ không thể xem số vé, danh sách món, tổng tiền hay mã xác thực của Khách A.
5. **Owner Table Management UX:** Thẻ bàn đang phục vụ hiển thị nhãn chuẩn POS Minimal Emerald *"Đang phục vụ · Đã có thiết bị đại diện"*. Tích hợp nút hành động và modal an toàn *"Hỗ trợ chuyển thiết bị"* với cảnh báo thu hồi quyền thiết bị cũ và hỗ trợ nhập mã ghép đôi (challenge code) từ thiết bị khách.

---

## 2. File Ownership & Modification Details

### A. Shared Contract Alignment (Presentation & Types)
- [src/types/contracts/exclusive-table-session.ts](file:///e:/Project/QR-Ordering-PV/src/types/contracts/exclusive-table-session.ts):
  - Định nghĩa union `TableSessionOrderingAccess`: `'eligible_unclaimed' | 'claimed_by_me' | 'table_in_use' | 'checkout_pending' | 'session_closed' | 'grant_expired' | 'verification_required' | 'admission_disabled'`.
  - Định nghĩa bảng mã lỗi chuẩn `EXCLUSIVE_SESSION_ERROR_MESSAGES` cho tiếng Việt thân thiện, không đổ lỗi cho kết nối mạng khi server trả lỗi nghiệp vụ.
  - Định nghĩa DTO cho quy trình khôi phục: `PublicRecoveryChallengeRequest`, `PublicRecoveryChallengeResponse`, `OwnerDeviceRecoverRequest`, `OwnerDeviceRecoverResponse`.
- [docs/contracts/types.ts](file:///e:/Project/QR-Ordering-PV/docs/contracts/types.ts):
  - Mở rộng `ApiErrorCode` thêm các mã lỗi: `SESSION_CHECKOUT_IN_PROGRESS`, `SESSION_CLOSED`, `GUEST_GRANT_EXPIRED`.

### B. Customer Presentation & Checkout Workflow
- [src/components/customer/TableVerificationCard.tsx](file:///e:/Project/QR-Ordering-PV/src/components/customer/TableVerificationCard.tsx):
  - Khi phiên được xác thực PIN thành công, hiển thị gợi ý chính sách sản phẩm: *"Phiên gọi món đã sẵn sàng. Bàn sẽ được giữ cho bạn sau khi đơn đầu tiên được xác nhận."*
  - Ngăn chặn người dùng hiểu lầm rằng nhập PIN xong là đã chiếm giữ bàn vĩnh viễn.
- [src/components/customer/order/useDineInCheckout.ts](file:///e:/Project/QR-Ordering-PV/src/components/customer/order/useDineInCheckout.ts):
  - Mở rộng `CheckoutErrorState` với các cờ `isTableInUse`, `isGrantExpired`.
  - Phân tách lỗi máy chủ (500, 409, 429) khỏi lỗi mất mạng vật lý (`navigator.onLine === false`).
  - Khi gặp HTTP 409 `TABLE_IN_USE`: hủy bỏ pending intent storage, giữ nguyên danh sách món trong giỏ (`canRetrySameKey: false`), đặt thông điệp chuẩn hóa: *"Bàn này đã có khách đặt món. Vui lòng liên hệ quán để được hỗ trợ."*
  - Xử lý các mã lỗi khóa phiên: `SESSION_CHECKOUT_IN_PROGRESS` / `SESSION_CHECKOUT_PENDING` (*"Bàn đang thanh toán, vui lòng chờ."*), `SESSION_CLOSED` (*"Phiên bàn đã kết thúc, hãy quét lại mã khi quán mở phiên mới."*).
- [src/components/customer/cart/PreCheckoutReview.tsx](file:///e:/Project/QR-Ordering-PV/src/components/customer/cart/PreCheckoutReview.tsx):
  - Thêm cờ `isTableInUse` vào điều kiện kiểm tra `canSubmitDineIn` để vô hiệu hóa nút Submit ngay khi bàn bị chiếm.
  - Render Card cảnh báo chuyên biệt `TABLE_IN_USE` với Icon Khóa (Lock), nền màu cam nhạt `#FEF6EE`, viền `#F9DBAF`, mô tả chi tiết quy định một thiết bị đại diện.
  - Cung cấp 2 CTA:
    - *"Xem lại giỏ hàng (chỉ xem)"*: Đóng review về màn hình giỏ để khách rà soát lại mà không lo mất dữ liệu.
    - *"Nhờ quán hỗ trợ"*: Mở dialog hướng dẫn khách nhờ nhân viên hỗ trợ chuyển quyền đại diện hoặc ghép đơn nhóm.
  - Nút Submit hiển thị trạng thái disabled: *"Bàn đang có khách đặt món"*.
- [src/components/customer/order/active-order-storage.ts](file:///e:/Project/QR-Ordering-PV/src/components/customer/order/active-order-storage.ts):
  - Khắc phục triệt để tình trạng rò rỉ đơn hàng (Cross-session / Cross-table leak).
  - Hàm `getActiveOrderSummary(qrCode, expectedSessionId)` bắt buộc đối soát `sessionId` khớp với phiên bàn hiện tại của máy chủ. Nếu chủ quán đã đóng hoặc mở phiên mới, bộ nhớ đệm tự động bị vô hiệu hóa và trả về `null`.
  - Loại bỏ fallback sang khóa lưu trữ toàn cục khi có mã QR cụ thể.
- [src/components/customer/bill/useCustomerTableBill.ts](file:///e:/Project/QR-Ordering-PV/src/components/customer/bill/useCustomerTableBill.ts):
  - Thêm `TABLE_IN_USE` và `GUEST_GRANT_EXPIRED` vào tập `deniedCodes`.
  - Khi thiết bị không có quyền truy cập hóa đơn của bàn (khách B), hook lập tức gán `bill = null` và `isAccessDenied = true`, đảm bảo không rò rỉ bất kỳ thông tin đơn hay danh sách món nào của khách A.
- [src/components/customer/QRResolutionStateView.tsx](file:///e:/Project/QR-Ordering-PV/src/components/customer/QRResolutionStateView.tsx):
  - Bổ sung state `'table_in_use'` vào `QRResolutionUiState`.
  - Hiển thị giao diện toàn trang với biểu tượng khóa bảo mật, nút *"Tải lại trạng thái"* và hướng dẫn liên hệ chủ quán khi việc phân giải QR phát hiện bàn đang có khách đặt món.
- [src/components/customer/CustomerQRContainer.tsx](file:///e:/Project/QR-Ordering-PV/src/components/customer/CustomerQRContainer.tsx):
  - Đồng bộ `expectedSessionId` khi nạp `activeOrderSummary` ban đầu.
  - Ánh xạ mã lỗi 409 hoặc `TABLE_IN_USE` sang visual state `table_in_use`.
  - Render banner cảnh báo nổi bật trên trang menu khi phát hiện bàn đã bị chiếm.

### C. Owner Presentation UX
- [src/components/owner/tables/TableManagementView.tsx](file:///e:/Project/QR-Ordering-PV/src/components/owner/tables/TableManagementView.tsx):
  - Bổ sung prop tùy chọn `onTransferDevice?: (tableId: string, sessionId: string, challenge?: string) => Promise<void>`.
  - Trạng thái bàn đang phục vụ có đơn hàng hiển thị: *"Đang phục vụ · Đã có thiết bị đại diện"*.
  - Hiển thị mục menu hành động *"Hỗ trợ chuyển thiết bị"* cho bàn đang có khách khi chủ quán có capability thực.
  - Triển khai modal xác nhận an toàn `TransferDeviceDialog`:
    - Giải thích rõ: Quyền gọi món của thiết bị cũ sẽ bị thu hồi ngay lập tức; thiết bị mới sau khi quét QR / nhập PIN sẽ là thiết bị đại diện mới.
    - Cung cấp ô nhập *"Mã ghép đôi khách hàng (Tùy chọn)"* phục vụ quy trình pairing challenge do khách cung cấp.
    - Xử lý trạng thái loading `isTransferringDevice`, thông báo lỗi rõ ràng nếu API thất bại, không tạo trạng thái lạc quan giả.

---

## 3. UI Interaction Matrix

| Tình huống người dùng | Trạng thái hiển thị (Visual State) | Hành động khả dụng (CTA) | Dữ liệu nhạy cảm / Cache |
|---|---|---|---|
| Khách A & B quét QR, nhập đúng PIN | Thẻ xác thực bàn thành công; dòng gợi ý chính sách: *"Bàn sẽ được giữ cho bạn sau khi đơn đầu tiên được xác nhận."* | Chọn món, thêm giỏ, xem giỏ hàng. | Chưa có thiết bị nào chiếm phiên. Chưa lưu order summary. |
| Khách A đặt đơn đầu thành công | Chuyển sang màn hình xác nhận đơn: Ticket #001, trạng thái đơn 'Chờ làm'. Nút *"Gọi thêm món"*. | Gọi thêm món đợt 2, theo dõi đơn hàng. | Lưu `activeOrderSummary` khớp đúng `(qrCode, session1)`. |
| Khách A gọi thêm đợt 2, 3 | Cập nhật số món mới vào danh sách đơn đang làm. | Tiếp tục gọi thêm khi phiên `open`. | Dùng cùng HttpOnly session cookie, không cần nhập lại PIN. |
| Khách B gửi đơn sau khi A đã chiếm (409) | Card cảnh báo *"Bàn đang được sử dụng"*, thông điệp: *"Bàn này đã có khách đặt món. Vui lòng liên hệ quán để được hỗ trợ."* Nút đặt món bị disabled: *"Bàn đang có khách đặt món"*. | *"Xem lại giỏ hàng (chỉ xem)"*, *"Nhờ quán hỗ trợ"*. | Giỏ hàng nguyên vẹn (read-only); không rò rỉ đơn của A; không tự động retry. |
| Khách B mở tab Hóa đơn bàn | Báo lỗi hoặc ẩn hóa đơn (`bill = null`, `isAccessDenied = true`). | *"Về thực đơn"*. | Tuyệt đối không hiển thị danh sách món, tổng tiền hay số vé của A. |
| Chủ quán bấm Chốt thanh toán (checkout) | Khách A và B đều thấy: *"Bàn đang được thanh toán. Bạn không thể gọi thêm món lúc này."* | Đợi thanh toán hoặc gọi nhân viên. | Submit order bị chặn hoàn toàn. |
| Chủ quán Đóng phiên & Mở phiên mới | Khách A mất quyền gọi món cũ; Khách B quét mã QR phiên mới được yêu cầu nhập PIN mới để mở phiên. | Nhập PIN phiên mới. | Bộ nhớ đệm phiên cũ bị xóa bỏ do lệch `expectedSessionId`. |
| Khách mang đi (Takeaway QR) | Giao diện mang đi thông thường, không hiện mã PIN, không áp dụng khóa một thiết bị. | Đặt món độc lập song song. | Nhiều khách đặt cùng lúc trên một mã QR mang đi bình thường. |

---

## 4. Verification Evidence

1. **TypeScript Typecheck:**  
   - Lệnh: `npm run typecheck`  
   - Kết quả: **Clean compilation (Exit code 0)**. Types generated successfully.
2. **Vitest Unit Suite:**  
   - Lệnh: `npx vitest run tests/ui/customer/exclusive-table-session.test.ts`  
   - Kết quả: **11/11 tests PASSED (100%)**
     - Contract & Policy Constants (4 tests)
     - Active Order Storage Session Isolation & Cache Partitioning (4 tests)
     - Customer Bill Hook Access Denial on `TABLE_IN_USE` (1 test)
     - Dine-in Checkout Error Mapping & Offline distinction (2 tests)
3. **Playwright Real Multi-Context Browser Suite:**  
   - Lệnh: `node tests/integration/exclusive-session/browser-acceptance.mjs`  
   - Kết quả: Đã ghi nhận đầy đủ vào [docs/reports/evidence/EXCLUSIVE_SESSION_I01_BROWSER.json](file:///e:/Project/QR-Ordering-PV/docs/reports/evidence/EXCLUSIVE_SESSION_I01_BROWSER.json).
