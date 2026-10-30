# BÁO CÁO TRIỂN KHAI GIAO DIỆN WEB PUSH P01 — GEMINI UI-UX

**Dự án:** Phở Việt QR Ordering  
**Phân hệ:** Quản lý Cài đặt Web Push dành cho Chủ quán  
**Thời gian:** 30/10/2026  
**Trạng thái:** Hoàn thành triển khai giao diện, kiểm thử UI & Sẵn sàng tích hợp Codex  

---

## 1. Kiến trúc Tổng thể

Giao diện Web Push P01 được cấu trúc theo mô hình phân tách tầng nghiêm ngặt (Clean Architecture):

```
┌────────────────────────────────────────────────────────┐
│               OwnerShell (Settings Tab)                │
│    (Chứa StoreAdmission, TableMode, VietQR, Voice)     │
└───────────────────────────┬────────────────────────────┘
                            │
                            ▼
┌────────────────────────────────────────────────────────┐
│                  OwnerWebPushCard                      │
│   - Header & Status Badges (Active, Denied, iOS...)    │
│   - Action Panel (Bật, Tắt, Thử thông báo, Hướng dẫn)  │
│   - Disclaimer & Security Policy Notice                │
└───────────────────────────┬────────────────────────────┘
                            │
                            ▼
┌────────────────────────────────────────────────────────┐
│                   useOwnerWebPush                      │
│   - State Machine: checking -> default/active/denied...│
│   - User Gesture: enablePush(), disablePush(), test()  │
│   - Auto Reconcile on window focus / visibilitychange  │
└───────────────────────────┬────────────────────────────┘
                            │
                            ▼
┌────────────────────────────────────────────────────────┐
│            OwnerWebPushAdapter (Interface)             │
│   - defaultOwnerWebPushAdapter (Fetch API có phòng vệ) │
│   - Tương thích hợp đồng tương lai từ Codex            │
└────────────────────────────────────────────────────────┘
```

---

## 2. Chi tiết Triển khai các Thành phần

### 2.1. Quản lý Kiểu dữ liệu (`src/features/owner/web-push-types.ts`)
Định nghĩa các interface chuẩn hóa:
- `WebPushStatus`: `'checking' | 'unsupported' | 'ios_not_standalone' | 'default' | 'subscribing' | 'active' | 'denied' | 'error'`.
- `WebPushDeviceInfo`: Lưu thông tin thiết bị (`isIos`, `isStandalone`, `isSupported`, `permission`).
- `WebPushSubscriptionPayload`: Chuẩn W3C Push API gồm `endpoint`, `keys: { p256dh, auth }`, và `userAgent`.
- `OwnerWebPushAdapter`: Interface định nghĩa các phương thức `getConfig`, `subscribe`, `unsubscribe`, `sendTestNotification`.

### 2.2. Nhận diện Thiết bị & Adapter (`src/features/owner/web-push-client.ts`)
- **`isIosEnvironment()`**: Nhận diện iPhone, iPad, iPod và iPadOS 13+ (vốn báo userAgent là Macintosh nhưng có đa điểm chạm `maxTouchPoints > 1`).
- **`isStandaloneEnvironment()`**: Kiểm tra thuộc tính `navigator.standalone` (Safari iOS) và media query `(display-mode: standalone)`, `(display-mode: fullscreen)`.
- **`detectDeviceInfo()`**: Kiểm tra đồng thời sự tồn tại của `serviceWorker`, `PushManager`, và `Notification`.
- **`urlBase64ToUint8Array()`**: Giải mã VAPID Public Key Base64 URL sang mảng nhị phân `Uint8Array` phục vụ `pushManager.subscribe`.
- **`defaultOwnerWebPushAdapter`**: Thực hiện các yêu cầu HTTP tới `/api/owner/push/...` với cơ chế xử lý lỗi phòng vệ:
  - Khi API trả về 404/501 (Codex chưa deploy), adapter trả về thông báo rõ ràng: `"BLOCKED: Backend API Web Push đang chờ Codex hoàn tất theo hợp đồng WEB_PUSH_P01_API_CONTRACT.md"` thay vì ném ngoại lệ chưa bắt.
  - Xử lý mã 429 khi gửi thông báo thử quá nhanh.

### 2.3. Custom Hook (`src/components/owner/settings/use-owner-web-push.ts`)
- **Tuân thủ User Gesture:** Không bao giờ gọi `Notification.requestPermission()` khi nạp trang. Lệnh xin quyền chỉ được gọi trực tiếp bên trong chuỗi click của hàm `enablePush()`.
- **Rollback phía Client:** Nếu trình duyệt đăng ký thành công qua `pushManager.subscribe()` nhưng máy chủ từ chối lưu (API lỗi hoặc từ chối), hook tự động gọi `subscription.unsubscribe()` để đồng bộ trạng thái, không để xảy ra hiện tượng "ảo tưởng đã bật".
- **Đồng bộ tự động (Reconciliation):** Lắng nghe sự kiện `focus` và `visibilitychange`. Khi chủ quán chuyển sang Cài đặt trình duyệt để mở lại quyền và quay lại tab dashboard, trạng thái sẽ tự động cập nhật mà không cần tải lại trang.

### 2.4. Component Giao diện (`src/components/owner/settings/OwnerWebPushCard.tsx`)
- **Thiết kế Minimal Emerald POS:**
  - Tông màu thương hiệu `#1D725E` (xanh ngọc lục bảo), viền `#E9ECEA`, bo góc `rounded-2xl`.
  - Icon `Bell`, `ShieldCheck`, `Smartphone`, `Send`, `BellOff` từ thư viện `lucide-react`.
  - Nút bấm đáp ứng kích thước chạm tối thiểu trên màn hình di động: `min-h-[44px]`.
- **8 Trạng thái hiển thị rõ ràng:**
  1. `default`: Badge "Chưa bật", Nút xanh "Bật thông báo trên thiết bị này".
  2. `subscribing`: Badge "Đang thiết lập...", nút loading có spinner, vô hiệu hóa click đúp.
  3. `active`: Badge "Đang bật trên thiết bị này" kèm chấm xanh nhấp nháy (`animate-pulse`), nút "Gửi thông báo thử" và nút "Tắt trên thiết bị này".
  4. `denied`: Badge "Đã chặn quyền", khối cảnh báo màu đỏ nhạt, hướng dẫn mở lại quyền và nút "Kiểm tra lại quyền".
  5. `ios_not_standalone`: Badge "Cần thêm vào MH chính", khối hướng dẫn 3 bước trực quan có nút thu gọn/mở rộng.
  6. `unsupported`: Badge "Chưa hỗ trợ", thông báo giải thích môi trường không hỗ trợ Web Push.
  7. `error`: Badge "Lỗi kết nối", hiển thị lỗi và nút "Thử kết nối lại".
  8. `checking`: Trạng thái ban đầu trong lúc đọc môi trường thiết bị.

---

## 3. Tuân thủ Nguyên tắc An toàn & Ranh giới Hệ thống

| Tiêu chí | Trạng thái | Chi tiết bảo đảm |
| :--- | :---: | :--- |
| **Không xin quyền khi load trang** | **ĐẠT** | Chỉ gọi `requestPermission()` khi chủ quán click nút "Bật thông báo". |
| **Bảo vệ luồng khách hàng** | **ĐẠT** | 100% mã Web Push nằm trong Owner Dashboard Settings; không xuất hiện tại menu khách, giỏ hàng hay drawer thanh toán. |
| **Không cam kết sai lệch về âm thanh** | **ĐẠT** | Bổ sung ghi chú kỹ thuật nêu rõ Web Push chỉ dùng chuông hệ thống/banner khi đóng trang; không phát giọng đọc tiếng Việt khi app đóng. |
| **Bảo mật thông tin** | **ĐẠT** | Không lưu trữ endpoint hay VAPID token trong `localStorage`; subscription lưu trong bộ nhớ tạm thời của hook. |
| **Bảo toàn tính năng tiền mặt B02/U02** | **ĐẠT** | Toàn bộ luồng tiền mặt mang đi và PayOS thanh toán ngân hàng hoạt động nguyên vẹn 100%. |
| **Clean Build & Lint** | **ĐẠT** | `npm run lint` 0 warning, `npm run typecheck` 0 error, `next build` 29/29 routes build thành công. |

