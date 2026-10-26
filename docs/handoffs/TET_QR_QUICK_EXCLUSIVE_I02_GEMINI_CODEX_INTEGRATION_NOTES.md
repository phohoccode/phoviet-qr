# TẾT QR QUICK + EXCLUSIVE TABLE SESSION I02 — GEMINI & CODEX INTEGRATION NOTES

**Author:** Gemini (Frontend UX, Client Adapters & Browser QA)  
**Recipient:** Codex (Backend Architecture, Database Migrations, RPCs & Security)  
**Date:** 2026-10-26 (Asia/Saigon)  
**Repository:** `E:\Project\QR-Ordering-PV`  
**Git Branch:** `qr-quick`  
**Referenced Contract:** `docs/handoffs/TET_QR_QUICK_EXCLUSIVE_I02_CODEX_CONTRACT.md`

---

## 1. Mục đích Tài liệu & Tình trạng Bàn giao

Tài liệu này ghi nhận quá trình tích hợp thực tế giữa giao diện người dùng (Gemini phụ trách) và máy chủ / cơ sở dữ liệu (Codex phụ trách) cho tính năng **Tết QR Quick + Exclusive Table Session I02**. 

Toàn bộ các yêu cầu từ bản hợp đồng kỹ thuật `TET_QR_QUICK_EXCLUSIVE_I02_CODEX_CONTRACT.md` đã được Gemini triển khai hoàn tất trên giao diện, vượt qua 100% các bài kiểm thử tự động (Unit, Typecheck và Playwright Browser E2E).

---

## 2. Danh mục API & Contracts Đã Tích hợp

| Endpoint | Method | Hợp đồng & DTO tiêu thụ | Thành phần UI / Hook tương ứng | Ghi chú tích hợp |
|---|---|---|---|---|
| `/api/owner/settings/ordering` | `GET` | `OrderingSettingsView` | `TableOrderingModeCard.tsx` | Nạp cấu hình chế độ bàn (`tableEntryMode`), chính sách định vị (`locationPolicy`), và phạm vi hiệu lực (`policyAppliesTo: 'new_sessions'`). |
| `/api/owner/settings/ordering` | `PATCH` | `PatchOrderingSettingsInput` | `TableOrderingModeCard.tsx` | Gửi kèm `expectedVersion`, `reason` (5–500 ký tự), và `acknowledgeRemoteQrRisk: true`. Bắt lỗi 409 và tự động nạp lại phiên bản mới. |
| `/api/public/qr/:code` | `GET` | `QRResolution` | `CustomerQRContainer.tsx`, `useCartStore` | Nhận `effectiveTableEntryMode: 'QR_QUICK'`, `requiresSessionCode: false`, `isSessionHolder`, `canAttemptFirstOrder`. |
| `/api/public/table-sessions/authorize` | `POST` | `AuthorizeSessionInput` | `api-client.ts` | Hỗ trợ cấp quyền truy cập theo định vị GPS nếu cấu hình `QR_QUICK_WITH_LOCATION`. |
| `/api/public/orders` | `POST` | `CreateOrderV1Input` | `usePresentationCart.ts`, `CartSheet.tsx` | Đơn hàng đầu tiên gửi kèm `clientRequestId` để claim bàn atomic; các đơn hàng tiếp theo của cùng thiết bị được ghi nhận vào cùng phiên. |
| `/api/owner/table-sessions/:id/bill` | `GET` | `TableBillView` | `TableBillSettlementSheet.tsx` | Lấy chi tiết hóa đơn bàn và `billVersion` phục vụ quá trình thanh toán. |
| `/api/owner/table-sessions/:id/settle` | `POST` | `SettleSessionInput` | `TableBillSettlementSheet.tsx`, `TableManagementView.tsx` | Hỗ trợ trọn vẹn 3 bước: `begin_checkout` → `confirm_received` (paid nhưng chưa giải phóng bàn) → `close` (giải phóng bàn thực sự). |
| `/api/public/table-sessions/:id/receipt` | `GET` | `GuestPaidReceipt` | `useCustomerTableBill.ts` | Xem hóa đơn hoàn tất sau khi bàn đã đóng. **Đã kiểm chứng không còn lỗi SQL 42703**. |

---

## 3. Các Điểm Khớp Nối Nghiệp vụ Trọng Tâm (Invariants & State Semantics)

### 3.1. Paid Alone ≠ Vacant (Thanh toán xong chưa giải phóng bàn)
- **Quy tắc Codex:** `confirm_received` chỉ ghi nhận khách đã thanh toán tiền (`paymentStatus = 'paid'`), phiên bàn vẫn giữ nguyên trạng thái `checkout_pending` để ngăn bàn bị chiếm khi khách chưa đứng dậy.
- **Hiện thực Gemini:**
  - `TableBillSettlementSheet.tsx` không tự ý đóng phiên hay gọi `onTableSessionClosed` khi thu ngân xác nhận thu tiền.
  - Sau khi thu tiền, giao diện hiển thị thông báo trạng thái rõ ràng và hiển thị nút hành động chính: **"Giải phóng bàn (Đóng phiên)"**.
  - Chỉ khi chủ quán bấm nút này, request `{ action: 'close', requestId, expectedVersion, confirm: true }` mới được gửi đến server.

### 3.2. Public Visitor với Null Session trong QR Quick
- **Quy tắc Codex:** Khi khách vãng lai quét QR bàn chưa ai đặt trong chế độ `QR_QUICK`, server trả về `requiresSessionCode: false`, `session: null`, và `canAttemptFirstOrder: true`.
- **Hiện thực Gemini:**
  - `src/features/cart/domain.ts` và `src/lib/validations/cart.ts` đã được cập nhật null guard: kiểm tra `if (resolution.session && resolution.session.status !== 'open')`, không gây crash giao diện khi `session === null`.
  - Giao diện hiển thị trạng thái chào đón: `Bàn 01 · Sẵn sàng đặt món`, không render form PIN.

### 3.3. Bảo mật Thông tin Khách B (Isolation & Privacy)
- Khi Khách A đã claim bàn, Khách B quét cùng QR sẽ nhận được `orderingAccess: 'table_in_use'`.
- Giao diện hiển thị banner cảnh báo: *"Bàn này đã có khách đặt món. Vui lòng dùng điện thoại đại diện của bàn hoặc liên hệ quán để được hỗ trợ."*
- Giỏ hàng của B được khóa thành chế độ xem (read-only), nút gửi đơn bị disabled.
- Khách B không thể xem hóa đơn tạm tính của Khách A (server trả 403 và client không hiển thị dữ liệu rỗng/giả).

---

## 4. Kết quả Kiểm thử Xác nhận (Verification Summary)

1. **Unit & Component Testing:**
   - Lệnh: `npx vitest run --config tests/ui/vitest.config.mts`
   - Kết quả: **41 / 41 files PASS (414 / 414 tests)**.
   - Bao gồm toàn bộ các bài test về Owner Setting Mode Card, Customer Order Header, Resolution State View, Cart Lock.

2. **TypeScript Compilation:**
   - Lệnh: `npm run typecheck`
   - Kết quả: **PASS (0 errors)**.

3. **Playwright Real Browser Acceptance:**
   - Lệnh: `node tests/integration/exclusive-session/i02-browser-acceptance.mjs`
   - Kết quả: **12 / 12 Scenarios PASS (Verdict: PASS)**.
   - File bằng chứng: `docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_BROWSER.json`.
   - **Xác nhận lỗi SQL 42703:** Hoàn toàn không còn lỗi `record "a" has no field "table_session_id"` khi truy cập hóa đơn đóng phiên thật.

---

## 5. Khuyến nghị Tiếp theo cho Codex & DevOps

1. **Chuẩn bị Rollout Database Migration:**
   - Hai migration `supabase/migrations/20261026000300_qr_quick_exclusive_i02.sql` và `supabase/migrations/20261026000400_i02_location_constraint_acl.sql` đã được kiểm chứng trên container local. Chỉ áp dụng lên target đã phân loại và staging được duyệt theo runbook `TET_QR_QUICK_EXCLUSIVE_I02_ROLLOUT_RUNBOOK.md`; chưa được áp dụng lên production.
2. **Theo dõi Log Vận hành Giờ cao điểm:**
   - Quan sát các mã lỗi 409 `TABLE_IN_USE`, 429 và 5xx trên hệ thống giám sát. Static QR có thể được dùng từ xa; không quảng bá QR Quick/GPS như xác thực hiện diện tuyệt đối.
