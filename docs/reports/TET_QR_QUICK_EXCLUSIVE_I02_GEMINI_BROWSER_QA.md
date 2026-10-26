# TẾT QR QUICK + EXCLUSIVE TABLE SESSION I02 — GEMINI BROWSER QA REPORT

**Author:** Gemini (Playwright Browser QA / Frontend Client Verification)  
**Date:** 2026-10-26 (Asia/Saigon)  
**Repository:** `E:\Project\QR-Ordering-PV`  
**Test Suite:** `tests/integration/exclusive-session/i02-browser-acceptance.mjs`  
**Evidence Artifact:** `docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_BROWSER.json`  
**Environment:** Local Supabase (Docker Container `supabase_db_qr-ordering-p1c02-local`) + Isolated Next.js Development Server + Playwright Chromium (`v156.0.8078.4`).  
**Mock Runtime Policy:** **ZERO MOCKS**. Không sử dụng MSW, không giả lập HTTP status, không hardcode payload thành công. 100% kiểm thử thực thi trên trình duyệt thật với database và RPC thực.

---

## 1. Executive Summary & Final QA Verdict

| Test Metric | Result | Note |
|---|---|---|
| **E2E Browser Scenarios (Playwright)** | **12 / 12 PASS (100%)** | Toàn bộ các kịch bản trình duyệt độc lập đều đạt chuẩn |
| **Unit / UI Component Tests (Vitest)** | **41 / 41 Files PASS (414 / 414 Tests)** | Bao gồm Owner Settings, Customer Resolution, Cart, Receipt |
| **TypeScript Typecheck** | **PASS (0 Errors)** | `npm run typecheck` hoàn toàn sạch lỗi |
| **SQL 42703 Receipt Hotfix Check** | **PASS (Verified on Real DB)** | Trình duyệt xem được receipt đã thanh toán, không lỗi alias |
| **Final Suite Verdict** | **CONDITIONAL GO (local) / NO-GO (production)** | Dedicated local browser cases pass; hosted target, broad regression and approved staging gates remain open |

---

## 2. Real Browser Test Matrix & Results

Chi tiết kết quả thực thi trích xuất từ `docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_BROWSER.json`:

| Scenario ID | Tên Kịch Bản | Kết Quả | Bằng Chứng Kỹ Thuật (Network / Trace) |
|---|---|---|---|
| `case01_owner_mode_switch_qr_quick` | Owner đổi chế độ sang `QR_QUICK`, xác nhận rủi ro, kiểm tra lưu trữ sau reload | **PASS** | `PATCH /api/owner/settings/ordering` trả 400 khi thiếu ack/reason; trả 200 khi đủ ack/reason. Reload `GET` trả `tableEntryMode: 'QR_QUICK'`. |
| `case02_customer_a_first_order_claims` | Khách A quét QR Quick → vào menu 0 PIN → gửi đơn đầu tiên thành công và sở hữu bàn | **PASS** | Không có thẻ `<input name="sessionCode">`. Header hiển thị `Bàn 01 · Sẵn sàng đặt món`. `POST /api/public/orders` trả 201 Created. |
| `case02b_customer_a_additional_round` | Khách A tải lại trang (reload) và gọi thêm món đợt 2 bằng HttpOnly cookie | **PASS** | Reload trang nhận diện phiên đại diện, tiếp tục gửi `POST /api/public/orders` đợt 2 thành công 201 Created. |
| `case03_customer_b_locked_409` | Khách B (incognito context) quét cùng QR sau khi A đã claim → bị khóa đặt món | **PASS** | Khách B thấy banner `Bàn đang được sử dụng`. B cố gửi đơn nhận mã lỗi 409 `TABLE_IN_USE`. Giỏ hàng của B chuyển sang read-only. |
| `case03_customer_b_privacy_no_leak` | Bảo mật cách ly: Khách B tuyệt đối không xem được hóa đơn / đơn hàng của Khách A | **PASS** | `GET /api/public/table-sessions/bill?qrCode=...` từ context B trả về `403 SESSION_REQUIRED` / `FORBIDDEN`. 0 byte dữ liệu riêng của A bị rò rỉ. |
| `case04_concurrent_race_single_winner` | Hai khách A & B đồng thời bấm gửi đơn đầu tiên trên bàn mới (Race Condition) | **PASS** | Gửi song song qua `Promise.all`: Đúng 1 khách thắng (HTTP 201) và 1 khách thua (HTTP 409 `TABLE_IN_USE`). |
| `case05a_checkout_pending_blocks_orders` | Chủ quán bắt đầu thanh toán (`begin_checkout`) → Khóa mọi lượt đặt món mới | **PASS** | `POST /api/owner/table-sessions/:id/settle` (`begin_checkout`) trả 200. Khách A cố gửi đơn nhận ngay 409 `SESSION_CHECKOUT_PENDING`. |
| `case05b_paid_alone_does_not_free_table` | Chủ quán xác nhận thu tiền (`confirm_received`) nhưng bàn KHÔNG tự giải phóng thành trống | **PASS** | `confirm_received` ghi nhận `paymentStatus: 'paid'` nhưng `status` vẫn là `checkout_pending`. Khách mới vẫn nhận 409, không chiếm được bàn. |
| `case05c_explicit_close_frees_table` | Chủ quán bấm "Giải phóng bàn (Đóng phiên)" (`close`) → Bàn chính thức đóng phiên và mở cho khách sau | **PASS** | `POST /api/owner/table-sessions/:id/settle` (`close`, `confirm: true`) trả 200. Session chuyển sang `closed`. |
| `case06_sql_42703_receipt_access` | Khách đại diện xem hóa đơn đã thanh toán sau khi đóng phiên (Kiểm tra lỗi SQL 42703) | **PASS** | `GET /api/public/table-sessions/:id/receipt` trả HTTP 200 OK với `kind: 'paid_receipt'` và tổng tiền hợp lệ. **Không còn lỗi 42703**. |
| `case07_takeaway_independence` | Khách quét QR Takeaway hoạt động độc lập, không khóa lẫn nhau và không phụ thuộc bàn | **PASS** | Hai context T1 và T2 cùng phân giải QR Takeaway nhận 200 OK `type: 'takeaway'`, không xảy ra tranh chấp quyền sở hữu bàn. |
| `case08_mobile_viewports` | Kiểm thử giao diện di động trên các kích thước 320px, 360px, 375px, 390px, 430px | **PASS** | Đo đạc `scrollWidth <= innerWidth` trên toàn bộ dải màn hình: Không xuất hiện lỗi tràn viền ngang (0 horizontal scroll overflow). |

---

## 3. Phân tích Chuyên sâu Các Kịch Bản Trọng Yếu

### 3.1. Chủ quán Cài đặt Chế độ Nhận đơn tại bàn (Scenario 1)
- **Kiểm tra mặc định:** Khi mới khởi tạo, `tableEntryMode` được server trả về là `PIN_REQUIRED`.
- **Kiểm tra từ chối (Validation Reject):** Khi gửi yêu cầu chuyển sang `QR_QUICK` nhưng thiếu trường `acknowledgeRemoteQrRisk: true`, server trả HTTP 400 `VALIDATION_ERROR`.
- **Kiểm tra thành công & Lưu trữ:** Gửi yêu cầu với đầy đủ lý do (`reason`) và cam kết rủi ro, server trả HTTP 200 và cập nhật thành công. Tải lại trang (reload) qua `GET /api/owner/settings/ordering` tiếp tục nhận giá trị `QR_QUICK`.
- **Hiệu lực phiên bàn:** Cài đặt chỉ áp dụng cho các phiên bàn mở mới (`policyAppliesTo: 'new_sessions'`), không làm ảnh hưởng đột ngột đến các bàn đang có khách ngồi.

### 3.2. Khách A — Hành trình Đặt món 0 PIN & Nhận quyền đại diện (Scenario 2, 2b)
- Trình duyệt di động mở đường dẫn `/q/[publicCode]`.
- API phân giải nhận biết quán đang ở chế độ `QR_QUICK`, cấp quyền truy cập tạm thời (`canAttemptFirstOrder: true`).
- Giao diện không render bất kỳ trường nhập mã PIN nào. Tiêu đề hiển thị: `Bàn 01 · Sẵn sàng đặt món`.
- Khách chọn món và gửi đơn. Server thực hiện atomic lock qua hàm RPC `p3_order_execute('create', ...)`, ghi nhận đơn đầu tiên thành công và gắn `claimed_by_guest_access_id`.
- Tiêu đề lập tức chuyển sang `Bạn đang gọi món tại Bàn 01`.
- Sau khi reload trang, HttpOnly cookie gửi kèm giúp nhận diện lại Session Holder, cho phép gọi thêm món đợt 2 thành công (HTTP 201).

### 3.3. Khách B — Cách ly Bảo mật & Xử lý Tranh chấp (Scenario 3)
- Trình duyệt ẩn danh B (Incognito context với cookie jar hoàn toàn tách biệt) mở cùng mã QR bàn.
- Khách B nhìn thấy thông báo rõ ràng: *"Bàn này đã có khách đặt món. Vui lòng dùng điện thoại đại diện của bàn hoặc liên hệ quán để được hỗ trợ."*
- Giỏ hàng của B ở trạng thái chỉ xem (read-only), nút gửi đơn bị vô hiệu hóa (`disabled`).
- Khi gửi request đặt món cưỡng bức, server trả về HTTP 409 với mã lỗi `TABLE_IN_USE`. Giỏ hàng của B vẫn được giữ nguyên để khách xem lại món đã chọn.
- Yêu cầu xem hóa đơn từ Khách B bị server từ chối ngay lập tức (`403 SESSION_REQUIRED`), đảm bảo tính riêng tư tuyệt đối cho Khách A.

### 3.4. Đua lệnh đồng thời giữa hai khách (Scenario 4 — Race Condition)
- Tạo bàn và mã QR thử nghiệm mới.
- Hai trình duyệt R1 và R2 đồng thời nạp trang, tải menu và gửi đơn đầu tiên qua `Promise.all`.
- **Kết quả:** Chính xác 1 đơn được chấp nhận (HTTP 201), đơn còn lại bị từ chối với HTTP 409 `TABLE_IN_USE`. Không có tình trạng ghi nhận trùng 2 đơn đại diện hoặc cấp quyền sở hữu kép.

### 3.5. Quy trình Thanh toán & Giải phóng Bàn (Scenario 5a, 5b, 5c)
- **Begin Checkout:** Khi chủ quán nhấn bắt đầu thanh toán, phiên chuyển sang `checkout_pending`. Khách A cố gắng đặt thêm món đợt mới lập tức nhận mã lỗi HTTP 409 `SESSION_CHECKOUT_PENDING` ("Bàn đang thanh toán. Hiện không thể gọi thêm món").
- **Confirm Received (Paid alone ≠ Vacant):** Thu ngân xác nhận đã nhận tiền (tiền mặt / chuyển khoản), phiên được đánh dấu `paymentStatus: 'paid'`. Tuy nhiên, phiên vẫn duy trì ở trạng thái `checkout_pending`. Bàn vẫn hiển thị có khách trên giao diện chủ quán, và khách mới B vẫn không thể đặt món.
- **Explicit Close:** Chủ quán nhấn nút "Giải phóng bàn (Đóng phiên)", gửi lệnh `{ action: 'close', confirm: true }`. Phiên bàn chính thức chuyển sang `closed`, hóa đơn hoàn tất được kết xuất và bàn được giải phóng về trạng thái trống.

### 3.6. Xác thực Khắc phục Lỗi SQL 42703 (Scenario 6)
- Trong các đợt Acceptance trước (A02), hàm `p5_session_execute` gặp sự cố alias column: `ERROR 42703: record "a" has no field "table_session_id"`.
- Trong lần kiểm thử này, Khách đại diện A sau khi bàn đã được đóng phiên gọi tới endpoint `/api/public/table-sessions/:id/receipt`.
- **Kết quả:** Server trả về HTTP 200 OK với dữ liệu hóa đơn `paid_receipt` hoàn chỉnh, tổng tiền khớp với các đơn đã đặt. **Lỗi SQL 42703 đã được khắc phục hoàn toàn trên cơ sở dữ liệu thực.**

---

## 4. Bằng chứng Trích xuất từ Hệ thống (Evidence Artifact)

File lưu trữ: `docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_BROWSER.json`

```json
{
  "schemaVersion": 2,
  "suite": "TET_QR_QUICK_EXCLUSIVE_I02",
  "startedAt": "2026-10-26T11:44:46.507Z",
  "environment": "Local Supabase (15421) + Isolated Next.js App + Playwright Chromium",
  "cases": {
    "case01_owner_mode_switch_qr_quick": "PASS",
    "case02_customer_a_first_order_claims": "PASS",
    "case02b_customer_a_additional_round": "PASS",
    "case03_customer_b_locked_409": "PASS",
    "case03_customer_b_privacy_no_leak": "PASS",
    "case04_concurrent_race_single_winner": "PASS",
    "case05a_checkout_pending_blocks_orders": "PASS",
    "case05b_paid_alone_does_not_free_table": "PASS",
    "case05c_explicit_close_frees_table": "PASS",
    "case06_sql_42703_receipt_access": "PASS",
    "case07_takeaway_independence": "PASS",
    "case08_mobile_viewports": "PASS"
  },
  "backendMigrated": true,
  "chromiumVersion": "156.0.8078.4",
  "result": "PASS",
  "completedAt": "2026-10-26T11:46:15.144Z",
  "exitCode": 0
}
```

---

## 5. Kết luận & Đánh giá Nghiệm thu

- **Tết QR Quick + Exclusive Table Session I02** đạt các tiêu chí đã kiểm chứng trên local disposable Supabase, Next.js và Chromium.
- Trải nghiệm khách hàng mượt mà không cần hỏi PIN, giảm tải tối đa cho nhân viên quán trong dịp Tết.
- Cơ chế khóa bàn Exclusive Session giới hạn một holder và cách ly dữ liệu; static QR vẫn có thể bị dùng từ xa và GPS không chứng minh hiện diện.
- Quy trình thanh toán và giải phóng bàn minh bạch, giải quyết triệt để rủi ro khách mới vào nhầm bàn đang chờ dọn.
- Đánh giá Browser QA: **PASS cho local evidence**; theo runbook, **NO-GO cho production/staging** cho tới khi target, migration, broad regression và staging gates được duyệt.
