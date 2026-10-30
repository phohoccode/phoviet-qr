# BÁO CÁO AUDIT GIAO DIỆN WEB PUSH P01 — GEMINI UI-UX

**Dự án:** Phở Việt QR Ordering  
**Phân hệ:** Chủ quán (Owner Dashboard) — Cài đặt Web Push Notifications  
**Thời gian thực hiện:** 30/10/2026  
**Vai trò:** Gemini (Chuyên trách UI-UX, Client Interaction & Permission Flow)  

---

## 1. Mục tiêu và Phạm vi Phân quyền (Gemini vs Codex)

- **Gemini phụ trách duy nhất:**
  - Thiết kế và triển khai giao diện Cài đặt Web Push trong tab Cài đặt của Chủ quán (`OwnerWebPushCard`).
  - Quản lý trạng thái client qua custom hook (`useOwnerWebPush`).
  - Hướng dẫn cài đặt PWA Màn hình chính cho iPhone/iPad (iOS 16.4+).
  - Adapter trung gian định kiểu TypeScript (`OwnerWebPushAdapter`) cho phép cắm trực tiếp backend của Codex khi sẵn sàng.
  - Xử lý các trạng thái: `checking`, `default`, `subscribing`, `active`, `denied`, `ios_not_standalone`, `unsupported`, `error`.
- **Ranh giới tuyệt đối không vi phạm:**
  - Không tự tạo API routes, migrations database, Supabase RLS, hoặc sửa DB auth/FIFO.
  - Không sửa đổi hoặc tự tạo file Service Worker `public/sw.js` (Codex là chủ sở hữu SW và Push Dispatcher).
  - Không đưa Web Push vào luồng khách hàng (Khách đặt món QR / giỏ hàng / thanh toán).
  - Giữ nguyên 100% thanh toán VietQR / PayOS và tính năng tiền mặt B02/U02 vừa hoàn tất.

---

## 2. Kết quả Khảo sát Thực tế Hiện trạng (Audit Findings)

### 2.1. Cấu trúc Tab Cài đặt Chủ quán (`OwnerShell.tsx`)
- Tab Cài đặt hiện tại render 4 Card chính trong `src/components/owner/OwnerShell.tsx`:
  1. `StoreAdmissionControlCard`: Điều khiển trạng thái tiếp nhận đơn hàng quán.
  2. `TableOrderingModeCard`: Quy trình đặt món tại bàn (Mã PIN / Quick QR).
  3. `TakeawayQrCard`: Quản lý QR Mua mang đi tại quầy.
  4. `VietQrPaymentSettingsCard`: Quản lý kết nối cổng thanh toán PayOS / VietQR.
  5. `VoiceNotificationSettingsCard`: Cấu hình âm báo và giọng đọc tiếng Việt khi mở tab dashboard.
- **Vị trí tích hợp tối ưu:** Ngay phía dưới `VoiceNotificationSettingsCard`, tạo thành nhóm chức năng Thông báo (Âm thanh Realtime khi mở tab + Web Push khi không mở tab).

### 2.2. Kiểm tra Hợp đồng Codex & Tài nguyên PWA
- `docs/handoffs/WEB_PUSH_P01_API_CONTRACT.md`: **Chưa tồn tại** (Codex chưa bàn giao).
- `public/sw.js`: **Chưa có** (thuộc quyền Codex triển khai).
- `public/site.webmanifest`: Đã có sẵn, cấu hình:
  - `name`: "Phở Việt"
  - `theme_color`: "#35977d"
  - `display`: "standalone"
  - `icons`: `/icons/icon-192.png`, `/icons/icon-512.png`.
- `src/app/layout.tsx`: Đã nạp `manifest: "/site.webmanifest"` và `apple-touch-icon`.

### 2.3. Ràng buộc Kỹ thuật WebKit iOS 16.4+
- Trên Safari iOS, Web Push API (`PushManager`) chỉ hoạt động khi website được cài đặt vào Màn hình chính (Home Screen) dưới dạng PWA và mở ở chế độ `standalone`.
- Nếu mở trong tab Safari thông thường, việc gọi `Notification.requestPermission()` sẽ bị từ chối hoặc báo lỗi.
- **Giải pháp UX:** Phát hiện môi trường iOS chưa ở chế độ standalone (`!isStandaloneEnvironment()`), hiển thị trạng thái `ios_not_standalone` cùng hướng dẫn 3 bước cụ thể (Chia sẻ -> Thêm vào MH chính -> Mở từ MH chính). Tuyệt đối không hiển thị nút xin quyền giả gây lỗi.

### 2.4. Ràng buộc Âm thanh & Bản quyền
- Web Push do hệ điều hành và trình duyệt điều phối, chỉ hiển thị banner hệ thống và âm báo mặc định của thiết bị khi ứng dụng đóng.
- **Ràng buộc:** Không cam kết hoặc quảng bá tính năng phát âm thanh MP3 hay giọng đọc tiếng Việt tùy chỉnh khi ứng dụng đã đóng. Đã bổ sung ghi chú kỹ thuật rõ ràng ngay trên card cài đặt.

---

## 3. Bản đồ File & Thành phần

| Đường dẫn file | Trạng thái | Nhiệm vụ |
| :--- | :--- | :--- |
| `src/features/owner/web-push-types.ts` | **Tạo mới** | Định nghĩa toàn bộ interfaces, trạng thái, payload cho Web Push |
| `src/features/owner/web-push-client.ts` | **Tạo mới** | Adapter HTTP client và hàm nhận diện thiết bị (iOS, Standalone, Push Support) |
| `src/components/owner/settings/use-owner-web-push.ts` | **Tạo mới** | Custom hook quản lý permission, subscription lifecycle, auto-resync |
| `src/components/owner/settings/OwnerWebPushCard.tsx` | **Tạo mới** | Component Card hiển thị trong cài đặt chủ quán |
| `src/components/owner/OwnerShell.tsx` | **Chỉnh sửa** | Import và nhúng `OwnerWebPushCard` vào Tab Cài đặt |
| `tests/ui/owner/owner-web-push-p01.test.ts` | **Tạo mới** | Test suite kiểm tra 8 trạng thái UI và tương tác adapter |

---

## 4. Kết luận Audit

Giao diện Web Push P01 được thiết kế tuân thủ 100% nguyên tắc Clean Architecture: Tách biệt hoàn toàn giữa UI State Machine và hạ tầng Network/Service Worker của Codex. Khi Codex hoàn tất hợp đồng và cung cấp API endpoints + `sw.js`, hệ thống sẽ hoạt động trơn tru mà không cần sửa đổi cấu trúc UI.

