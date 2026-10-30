# TÀI LIỆU BÀN GIAO TÍCH HỢP WEB PUSH P01 — GEMINI TỚI CODEX

**Dự án:** Phở Việt QR Ordering  
**Từ:** Gemini (Chuyên trách UI-UX / Client Component)  
**Tới:** Codex (Chuyên trách Backend / Service Worker / Push Dispatcher)  
**Ngày bàn giao:** 30/10/2026  
**Trạng thái tích hợp:** UI Hoàn tất 100% · Đã kết nối đầy đủ Hợp đồng P01-v1 từ Codex (LOCKED)

---

## 1. Tóm tắt Phạm vi Công việc đã Hoàn thành

Gemini đã xây dựng hoàn chỉnh giao diện cấu hình Web Push cho Chủ quán và kết nối với hợp đồng **P01-v1** do Codex ban hành:
1. **Component Thẻ Cài đặt:** [`OwnerWebPushCard`](file:///e:/Project/QR-Ordering-PV/src/components/owner/settings/OwnerWebPushCard.tsx) đặt tại Tab Cài đặt trong [`OwnerShell`](file:///e:/Project/QR-Ordering-PV/src/components/owner/OwnerShell.tsx), ngay dưới thẻ Âm báo & Giọng nói.
2. **Hook Quản lý Trạng thái:** [`useOwnerWebPush`](file:///e:/Project/QR-Ordering-PV/src/components/owner/settings/use-owner-web-push.ts) xử lý trọn vẹn vòng đời quyền trình duyệt, đăng ký `PushManager`, tự động đồng bộ khi chuyển đổi tab/visibilitychange, và xử lý postMessage `PHOVIET_PUSH` từ `sw.js`.
3. **Adapter Khách hàng (API Client):** [`defaultOwnerWebPushAdapter`](file:///e:/Project/QR-Ordering-PV/src/features/owner/web-push-client.ts) kết nối trực tiếp các routes `/api/owner/push/config`, `/api/owner/push/subscriptions`, `/api/owner/push/subscriptions/me`, và `/api/owner/push/test`.
4. **Hướng dẫn Cài đặt PWA iOS 16.4+:** Tự động phát hiện iPhone/iPad chưa cài ra Màn hình chính để hiển thị hướng dẫn 3 bước thay vì gọi xin quyền gây lỗi.
5. **Bộ Kiểm thử Tự động:** [`owner-web-push-p01.test.ts`](file:///e:/Project/QR-Ordering-PV/tests/ui/owner/owner-web-push-p01.test.ts) bao phủ 100% các trạng thái của State Machine (9/9 pass).

---

## 2. Danh sách File Triển khai & Thay đổi

| STT | File / Đường dẫn | Loại thay đổi | Trách nhiệm sở hữu |
| :---: | :--- | :---: | :---: |
| 1 | `src/features/owner/web-push-types.ts` | Tạo mới | **Gemini** (Chia sẻ hợp đồng kiểu với Codex) |
| 2 | `src/features/owner/web-push-client.ts` | Tạo mới | **Gemini** (Adapter kết nối HTTP) |
| 3 | `src/components/owner/settings/use-owner-web-push.ts` | Tạo mới | **Gemini** (UI State Machine) |
| 4 | `src/components/owner/settings/OwnerWebPushCard.tsx` | Tạo mới | **Gemini** (React Client Component) |
| 5 | `src/components/owner/OwnerShell.tsx` | Chỉnh sửa | Nhúng thẻ cài đặt vào Tab Cài đặt (Lines 22-23 & 225-227) |
| 6 | `tests/ui/owner/owner-web-push-p01.test.ts` | Tạo mới | **Gemini** (Unit/Integration Test UI) |
| 7 | `docs/reports/WEB_PUSH_P01_GEMINI_UI_AUDIT.md` | Báo cáo | Báo cáo khảo sát |
| 8 | `docs/reports/WEB_PUSH_P01_GEMINI_UI_IMPLEMENTATION.md` | Báo cáo | Báo cáo chi tiết triển khai |
| 9 | `docs/reports/WEB_PUSH_P01_GEMINI_UI_QA_MATRIX.md` | Báo cáo | Ma trận kiểm thử |
| 10 | `docs/handoffs/WEB_PUSH_P01_UI_INTEGRATION_HANDOFF.md` | Bàn giao | Tài liệu này |

---

## 3. Các Trạng thái Giao diện (UI States)

Giao diện tự động render một trong các trạng thái sau dựa trên môi trường thực tế:

| Trạng thái | Điều kiện kích hoạt | Hành vi giao diện |
| :--- | :--- | :--- |
| `default` | Trình duyệt hỗ trợ, quyền `default` | Hiển thị nút "Bật thông báo trên thiết bị này" (User Gesture). |
| `subscribing` | Đang trong chuỗi xin quyền hoặc POST server | Loading spinner, vô hiệu hóa các nút để chống click đúp. |
| `active` | Quyền `granted`, có subscription trên SW & Server | Badge xanh nhấp nháy, nút "Gửi thông báo thử" và "Tắt trên thiết bị này". |
| `ios_not_standalone` | iOS Safari chưa thêm vào Home Screen | Khung hướng dẫn 3 bước thêm vào MH chính; không xin quyền trước khi cài. |
| `denied` | Quyền bị chặn (`permission === 'denied'`) | Hướng dẫn mở Cài đặt trình duyệt và nút "Kiểm tra lại quyền". |
| `unsupported` | Thiếu PushManager hoặc ServiceWorker | Thông báo giải thích thiết bị không hỗ trợ. |
| `error` | Lỗi mạng hoặc máy chủ từ chối lưu subscription | Thông báo lỗi cụ thể kèm nút "Thử kết nối lại" (tự động rollback cục bộ). |

---

## 4. Hợp đồng API Kỳ vọng từ Codex (Contract Expectations)

Adapter [`defaultOwnerWebPushAdapter`](file:///e:/Project/QR-Ordering-PV/src/features/owner/web-push-client.ts) đã sẵn sàng các đường dẫn sau:

### 4.1. Lấy cấu hình & Khóa VAPID
- **Endpoint:** `GET /api/owner/push/config`
- **Quyền:** Đã đăng nhập Chủ quán (Owner Session)
- **Response Format:**
  ```json
  {
    "configured": true,
    "vapidPublicKey": "BEl62iUYg...Base64PublicKeyString..."
  }
  ```

### 4.2. Lưu Đăng ký Thiết bị
- **Endpoint:** `POST /api/owner/push/subscriptions`
- **Payload:**
  ```json
  {
    "endpoint": "https://fcm.googleapis.com/fcm/send/...",
    "keys": {
      "p256dh": "...",
      "auth": "..."
    },
    "userAgent": "Mozilla/5.0..."
  }
  ```
- **Response Format:**
  ```json
  {
    "success": true,
    "data": { "deviceId": "sub-uuid-1234" }
  }
  ```

### 4.3. Hủy Đăng ký Thiết bị
- **Endpoint:** `DELETE /api/owner/push/subscriptions`
- **Payload:**
  ```json
  {
    "endpoint": "https://fcm.googleapis.com/fcm/send/..."
  }
  ```
- **Response Format:**
  ```json
  {
    "success": true
  }
  ```

### 4.4. Gửi Thông báo Thử nghiệm
- **Endpoint:** `POST /api/owner/push/test`
- **Rate Limit:** Tối đa 1 lần mỗi 30 giây (trả về HTTP 429 nếu spam)
- **Response Format:**
  ```json
  {
    "success": true,
    "message": "Đã gửi yêu cầu thông báo thử nghiệm đến thiết bị."
  }
  ```

### 4.5. Service Worker (`public/sw.js`)
Codex cần tạo file `public/sw.js` xử lý 2 sự kiện chính:
1. `self.addEventListener('push', (event) => { ... })`:
   - Phân tích payload (Tiêu đề, Nội dung đơn mới, Icon `/icons/icon-192.png`, Badge `/icons/icon-192.png`, Deep link url `/dashboard?tab=orders`).
   - Gọi `self.registration.showNotification(...)`.
2. `self.addEventListener('notificationclick', (event) => { ... })`:
   - Đóng thông báo (`event.notification.close()`).
   - Mở hoặc focus cửa sổ `clients.openWindow(targetUrl)`.

---

## 5. Hiện trạng Tích hợp Hợp đồng P01-v1

> [!NOTE]
> **Hợp đồng P01-v1 đã được Codex ban hành và khóa (CONTRACT LOCKED):**
> 1. Tài liệu `docs/handoffs/WEB_PUSH_P01_API_CONTRACT.md` đã có mặt với phiên bản `P01-v1`.
> 2. Các API routes `/api/owner/push/config`, `/api/owner/push/subscriptions`, `/api/owner/push/subscriptions/me`, `/api/owner/push/test` đã được Codex tạo trong `src/app/api/owner/push/`.
> 3. File `public/sw.js` đã được Codex triển khai với revision `P01-v1`.
> 4. Gemini đã kết nối adapter `defaultOwnerWebPushAdapter` chuẩn 100% theo hợp đồng này.
>
> **Lưu ý kiểm thử môi trường thật (Real Device / Production):**
> - Để Push hoạt động trên thiết bị thực tế, máy chủ cần được cấu hình cặp khóa VAPID hợp lệ (`VAPID_PUBLIC_KEY` và `VAPID_PRIVATE_KEY`) trong biến môi trường theo chuẩn `.env.example`. Client tự động đọc public key qua authenticated endpoint `/api/owner/push/config`.
> - Trên iPhone/iPad thực tế, cần kiểm tra ở chế độ Màn hình chính (iOS 16.4+) theo hướng dẫn của giao diện.

---

## 6. Hướng dẫn Merge và Bước Tiếp theo cho Codex

1. Kéo các thay đổi UI của Gemini từ working tree:
   - Các file trong `src/features/owner/web-push-*`
   - Các file trong `src/components/owner/settings/*web-push*`
   - File `src/components/owner/OwnerShell.tsx`
2. Codex triển khai:
   - Bảng cơ sở dữ liệu `owner_push_subscriptions` trong Supabase kèm RLS.
   - Các API routes trong `src/app/api/owner/push/`.
   - File `public/sw.js` trong thư mục `public/`.
   - Viết `docs/handoffs/WEB_PUSH_P01_API_CONTRACT.md`.
3. Kiểm tra E2E Transport:
   - Chủ quán đăng nhập -> Cài đặt -> Bật thông báo -> Nhận VAPID Key thật -> Nhấn "Gửi thông báo thử".
