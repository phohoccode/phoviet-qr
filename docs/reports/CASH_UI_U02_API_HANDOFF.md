# CASH_UI_U02_API_HANDOFF — Hợp đồng tích hợp API Codex & Gemini

**Phiên bản:** U02 / B02 Alignment  
**Ngày:** 2026-10-30  
**Chủ sở hữu:**
- **Codex:** Phụ trách Backend, Database migrations, RPC, Webhook, Business rules, và API contracts.
- **Gemini:** Phụ trách React client components, Client API hooks, Visual QA và trải nghiệm người dùng.

---

## 1. Hợp đồng Khách yêu cầu trả tiền mặt (Guest Request)

Khách hàng đang ở màn hình thanh toán đơn mang đi (`TakeawayPaymentView`) có thể gửi yêu cầu thanh toán tiền mặt tại quầy.

### Endpoint
`POST /api/public/orders/:id/request-cash-payment`

### Request Specification
- **Method:** `POST`
- **Headers:**
  - `Content-Type: application/json`
  - `Origin: <exact_app_origin>`
  - `Cookie: <HttpOnly guest capability cookie>`
- **Body:**
  ```json
  {
    "requestId": "<uuid-v4>"
  }
  ```

### Response & Behavior
- **200 OK:**
  ```json
  {
    "data": {
      "id": "<order-id>",
      "type": "takeaway",
      "status": "pending_payment",
      "paymentStatus": "pending",
      "cashPaymentRequested": true,
      "canRequestCash": true,
      "canConfirmCash": true,
      "paymentMethod": "payos",
      "totalVnd": 29000
    },
    "error": null
  }
  ```
- **Nguyên tắc bảo mật:** Yêu cầu này chỉ ghi nhận cờ `cashPaymentRequested = true`. Tuyệt đối không sinh số thứ tự FIFO, không tạo đơn mới, không làm thay đổi trạng thái sang `paid` và không có quyền xác nhận thu tiền.
- **Tính lũy đẳng:** Gọi lại nhiều lần với cùng hoặc khác `requestId` là an toàn.
- **Mã lỗi phổ biến:**
  - `400 VALIDATION_ERROR`: `requestId` không phải UUID chuẩn hoặc body chứa trường ngoài spec.
  - `401 / 403`: Cookie của khách không hợp lệ hoặc không sở hữu đơn hàng này.
  - `404 ORDER_NOT_FOUND`: Đơn hàng không tồn tại trong store scope.
  - `409 INVALID_STATE_TRANSITION`: Đơn hàng đã quá hạn, đã hủy hoặc đã thanh toán.

---

## 2. Hợp đồng Chủ quán xác nhận thu tiền mặt (Owner Confirmation)

Chủ quán xác nhận thực tế đã thu đủ tiền mặt tại quầy từ panel chi tiết đơn hàng (`OrderDetailPanel`).

### Endpoint
`POST /api/owner/orders/:id/confirm-cash-payment`

### Request Specification
- **Method:** `POST`
- **Headers:**
  - `Content-Type: application/json`
  - `Origin: <exact_app_origin>`
  - `Cookie: <HttpOnly authenticated owner session>`
- **Body:**
  ```json
  {
    "requestId": "<uuid-v4>",
    "receivedConfirmed": true
  }
  ```

### Response & Behavior
- **200 OK:**
  ```json
  {
    "data": {
      "id": "<order-id>",
      "type": "takeaway",
      "status": "accepted",
      "paymentStatus": "paid",
      "ticketNo": 15,
      "paymentMethod": "cash",
      "cashPaymentRequested": true,
      "payment": {
        "kind": "takeaway",
        "status": "paid",
        "intentStatus": "succeeded"
      }
    },
    "error": null
  }
  ```
- **Nguyên tắc lũy đẳng & Quản lý Request ID:**
  Client (`use-owner-order-actions.ts`) tạo một UUID ngẫu nhiên cho mỗi phiên bấm xác nhận và **bắt buộc giữ nguyên UUID này** khi gặp sự cố mạng hoặc phản hồi HTTP 500. Thử lại với cùng UUID sẽ trả về đúng bản ghi đã được xác nhận (an toàn tuyệt đối, không thu tiền 2 lần).
- **Quy tắc giải quyết tranh chấp (Reconciliation Guard):**
  Nếu khách đã chuyển khoản payOS trước đó hoặc cổng thanh toán đang xử lý giao dịch dở dang, server sẽ từ chối xác nhận tiền mặt với mã lỗi `409 PAYMENT_REVIEW_REQUIRED`. Giao diện hiển thị thông báo cần đối soát và không tự ý chuyển thành PAID.
- **Mã lỗi phổ biến:**
  - `401 / 403 FORBIDDEN`: Phiên đăng nhập hết hạn hoặc người dùng không có vai trò `owner` tại quán.
  - `409 PAYMENT_REVIEW_REQUIRED`: Đơn hàng có phát sinh giao dịch ngân hàng cần đối soát.
  - `409 DUPLICATE_REQUEST_CONFLICT`: Xung đột phiên bản đơn hàng hoặc đơn đã được xác nhận ở nơi khác.

---

## 3. Cấu trúc trường chiếu đọc (Read Projections)

Các API đọc hiện có:
- Khách: `GET /api/public/orders/:id`, `GET /api/public/payments/:intentId`.
- Chủ quán: `GET /api/owner/orders?view=exceptions&orderId=:id`.

Các trường bổ sung (Additive Fields) trên `OrderDetail` và `OrderSummary`:
```ts
paymentMethod?: 'cash' | 'payos';
cashPaymentRequested?: boolean;
canRequestCash?: boolean;
canConfirmCash?: boolean;
```

---

## 4. Sự kiện & Chuyển tiếp Khách hàng (Events & Transition)

- Khi chủ quán xác nhận tiền mặt thành công, server commit atomic transaction và phát ra 2 sự kiện:
  1. `payment.updated` (cho intent)
  2. `order.accepted` (cho đơn hàng và ticket FIFO)
- Client của khách (`use-takeaway-payment.ts`) tự động poll snapshot mỗi 5 giây (kết hợp realtime channel).
- Khi snapshot trả về `status === "accepted"` và `payment.status === "paid"`, hàm `paymentUiFromOrder` lập tức trả về `'paid'`.
- Giao diện `TakeawayPaymentView` hiển thị thẻ "Đã nhận thanh toán thành công!" kèm số phiếu FIFO `#015` và tự động điều hướng sang `OrderTrackingView` (`/order/:id`) sau 1.5 giây. Không cần xây dựng màn hình mới.

