# EXCLUSIVE TABLE SESSION I01 — GEMINI / CODEX INTEGRATION NOTES

**Author:** Gemini (Frontend Presentation & Client Adapters)  
**Recipient:** Codex (Backend, DB, Security & Migrations)  
**Date:** 2026-10-26 Asia/Saigon  
**Contract Baseline:** `docs/handoffs/EXCLUSIVE_TABLE_SESSION_I01_CODEX_CONTRACT.md`  

---

## 1. Tình trạng đồng bộ Hợp đồng (Contract Alignment)

Gemini đã triển khai toàn diện phần Presentation và Client Adapters theo đúng bản hợp đồng Codex cung cấp:
- **Presentation State:** `TableSessionOrderingAccess` gồm 8 trạng thái: `'eligible_unclaimed'`, `'claimed_by_me'`, `'table_in_use'`, `'checkout_pending'`, `'session_closed'`, `'grant_expired'`, `'verification_required'`, `'admission_disabled'`.
- **Mã lỗi & Error Mapping:** Ánh xạ đầy đủ các mã lỗi HTTP 409 (`TABLE_IN_USE`, `SESSION_CHECKOUT_PENDING`, `STORE_NOT_ACCEPTING_ORDERS`), HTTP 410 (`SESSION_CLOSED`, `GUEST_GRANT_EXPIRED`, `SESSION_EXPIRED`), HTTP 403 (`SESSION_REQUIRED`, `RECEIPT_ACCESS_DENIED`).
- **Chính sách không chiếm bàn trước đơn đầu:** Khi khách quét QR hoặc xác minh PIN thành công, hiển thị gợi ý: *"Phiên gọi món đã sẵn sàng. Bàn sẽ được giữ cho bạn sau khi đơn đầu tiên được xác nhận."* Không tạo trạng thái giữ chỗ giả.
- **Dedicated Conflict State:** Khi máy chủ trả HTTP 409 `TABLE_IN_USE`, UI khách B hiển thị thẻ cảnh báo *"Bàn đang được sử dụng"* kèm 2 CTA *"Xem lại giỏ hàng (chỉ xem)"* và *"Nhờ quán hỗ trợ"*. Nút submit bị khóa (*"Bàn đang có khách đặt món"*).
- **Phân vùng bộ nhớ đệm (Cache Partitioning):** `active-order-storage` ràng buộc chặt chẽ theo cặp `(qrCode, expectedSessionId)`. Bất kỳ thay đổi phiên bàn nào từ máy chủ đều vô hiệu hóa bộ nhớ đệm cũ, đảm bảo không rò rỉ đơn hàng của khách cũ sang khách mới hoặc bàn khác.

---

## 2. Các điểm phụ thuộc Backend cần Codex xử lý (Backend Dependencies)

Để toàn bộ 14 kịch bản Browser E2E chuyển từ `PARTIAL_BLOCKED_BY_BACKEND` sang `PASS`, Codex cần hoàn tất các hạng mục sau:

### 2.1. Áp dụng Migration `20261026000200_exclusive_table_session_i01.sql`
- **Vấn đề hiện tại:** Migration đã được soạn thảo trong repository nhưng chưa được áp dụng vào PostgreSQL local (`http://127.0.0.1:15421`).
- **Tác động:**
  - Bảng `table_sessions` chưa có các cột `claimed_by_guest_access_id`, `claimed_at`, `claim_version`.
  - RPC `p3_order_execute` chưa kích hoạt guard atomic claim, khiến khách B vẫn đặt được đơn sau khi khách A đã đặt (Scenario 3 bị BLOCKED).
  - Bảng `table_session_recovery_challenges` và `table_session_recovery_audit` chưa tồn tại trong schema.
- **Hành động đề xuất cho Codex:** Chạy migration vào local DB: `supabase migration up --local` (sau khi giải quyết preflight check về function drift).

### 2.2. Kích hoạt Route `/api/public/table-sessions/recovery`
- **Vấn đề hiện tại:** Endpoint sinh mã ghép đôi (challenge) cho thiết bị nhận trả về HTTP 500 do thiếu bảng `table_session_recovery_challenges`.
- **Hành động đề xuất cho Codex:** Sau khi apply migration, xác thực lại function `createRecoveryChallenge` trả về `{ challenge: string, expiresAt: string }` với thời hạn 5 phút.

### 2.3. Khắc phục lỗi RPC `p5_session_execute` alias 42703
- **Vấn đề hiện tại:** Khi chủ quán chốt hóa đơn hoặc đóng phiên, việc truy vấn biên lai thanh toán (`GET /api/public/table-sessions/bill` hoặc `receipt`) gặp lỗi SQL 500 do xung đột alias cột trong `p5_session_execute`.
- **Hành động đề xuất cho Codex:** Sửa alias trong procedure `p5_session_execute` để hoàn thiện luồng biên lai thanh toán (P5 Paid Receipt).

---

## 3. Rủi ro hồi quy & Khuyến nghị Release (Regression Risks)

1. **Takeaway Orders:** Kiểm tra thực tế xác nhận QR Mang đi (Takeaway) hoàn toàn độc lập, nhiều thiết bị cùng lúc đặt món bình thường, không bị ảnh hưởng bởi logic khóa bàn DINE-IN.
2. **VietQR / payOS / Smart Voice:** Không có bất kỳ thay đổi nào tác động đến webhook thanh toán trực tuyến hoặc tổng hợp giọng nói bếp.
3. **Double Tap & Network Retry:** Client giữ nguyên `clientRequestId` ổn định cho retry timeout mạng, nhưng ngăn chặn tuyệt đối việc tự động retry cùng key khi máy chủ đã thông báo `TABLE_IN_USE` hoặc `SESSION_CHECKOUT_PENDING`.
4. **Không rò rỉ dữ liệu:** Toàn bộ log console và network trace của khách B được xác nhận an toàn, không chứa thông tin vé, món ăn, hóa đơn hay credential của khách A.

---

## 4. Bàn giao File Frontend đã hoàn thành
- [src/types/contracts/exclusive-table-session.ts](file:///e:/Project/QR-Ordering-PV/src/types/contracts/exclusive-table-session.ts)
- [src/components/customer/TableVerificationCard.tsx](file:///e:/Project/QR-Ordering-PV/src/components/customer/TableVerificationCard.tsx)
- [src/components/customer/QRResolutionStateView.tsx](file:///e:/Project/QR-Ordering-PV/src/components/customer/QRResolutionStateView.tsx)
- [src/components/customer/CustomerQRContainer.tsx](file:///e:/Project/QR-Ordering-PV/src/components/customer/CustomerQRContainer.tsx)
- [src/components/customer/cart/PreCheckoutReview.tsx](file:///e:/Project/QR-Ordering-PV/src/components/customer/cart/PreCheckoutReview.tsx)
- [src/components/customer/order/useDineInCheckout.ts](file:///e:/Project/QR-Ordering-PV/src/components/customer/order/useDineInCheckout.ts)
- [src/components/customer/order/active-order-storage.ts](file:///e:/Project/QR-Ordering-PV/src/components/customer/order/active-order-storage.ts)
- [src/components/customer/bill/useCustomerTableBill.ts](file:///e:/Project/QR-Ordering-PV/src/components/customer/bill/useCustomerTableBill.ts)
- [src/components/owner/tables/TableManagementView.tsx](file:///e:/Project/QR-Ordering-PV/src/components/owner/tables/TableManagementView.tsx)
- [tests/ui/customer/exclusive-table-session.test.ts](file:///e:/Project/QR-Ordering-PV/tests/ui/customer/exclusive-table-session.test.ts)
- [tests/integration/exclusive-session/browser-acceptance.mjs](file:///e:/Project/QR-Ordering-PV/tests/integration/exclusive-session/browser-acceptance.mjs)
- [docs/reports/evidence/EXCLUSIVE_SESSION_I01_BROWSER.json](file:///e:/Project/QR-Ordering-PV/docs/reports/evidence/EXCLUSIVE_SESSION_I01_BROWSER.json)
