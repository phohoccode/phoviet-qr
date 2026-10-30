# Hướng Dẫn Phát Triển & Kiểm Thử — Phở Việt QR Ordering

Tài liệu dành cho kỹ sư phát triển và kiểm thử hệ thống Phở Việt QR Ordering.

---

## 1. Yêu cầu Môi trường

- **Node.js:** `>= 22.13.1` (nhánh Node 22 LTS)
- **npm:** `>= 10.9.2` (nhánh npm 10)
- **Supabase:** Phiên bản local CLI hoặc Supabase Cloud project đã áp dụng migrations

---

## 2. Cài đặt & Khởi chạy

### 2.1. Cài đặt gói phụ thuộc & File môi trường

```powershell
npm ci
Copy-Item .env.example .env.local
```

Điền các biến môi trường cần thiết theo `.env.example`:
- Supabase credentials (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`)
- Khóa bảo mật phiên bàn & mã PIN (`TABLE_SESSION_ENCRYPTION_KEYS`, `TABLE_PIN_HMAC_KEYS`)
- Cổng thanh toán (`PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`)
- Thông báo đẩy Web Push (`WEB_PUSH_ENABLED`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`)

### 2.2. Khởi chạy Local Development Server

```powershell
npm run dev
```

- Mở ứng dụng khách tại [http://localhost:3000](http://localhost:3000)
- Lệnh này khởi động cả Next.js và dispatcher Web Push local. Mở bảng điều khiển chủ quán tại [http://localhost:3000/login](http://localhost:3000/login)

### 2.3. Chạy dispatcher Web Push ở local

Nút **Gửi thông báo thử** xếp một job bền vững vào database; dispatcher gửi job tới Push provider. `npm run dev` đã khởi động dispatcher tự động. Nếu chạy `next dev` trực tiếp, hãy dùng terminal thứ hai:

```powershell
npm run push:worker:dev
```

Lệnh này nạp `.env.local` rồi chạy worker. Nếu worker chưa chạy, UI vẫn có thể báo đã xếp yêu cầu nhưng thông báo sẽ nằm ở trạng thái `pending` và chưa xuất hiện trên thiết bị.

---

## 3. Kiểm tra Chất lượng Mã nguồn & Kiểm thử

Trước khi mở Pull Request hoặc tích hợp mã nguồn, bắt buộc kiểm tra các rào chắn sau:

```powershell
# 1. Kiểm tra kiểu tĩnh TypeScript
npm run typecheck

# 2. Kiểm tra quy chuẩn mã nguồn (ESLint không có warning)
npm run lint

# 3. Chạy toàn bộ bộ kiểm thử giao diện & tính năng
npx vitest run --config tests/ui/vitest.config.mts

# 4. Kiểm tra biên dịch sản phẩm (Next.js Production Build)
npm run build
```

---

## 4. Tài liệu Kỹ thuật & Hợp đồng API

- [Kiến trúc hệ thống](ARCHITECTURE.md)
- [API và mô hình dữ liệu](docs/contracts/API_CONTRACT_V1.md)
- [Hợp đồng Web Push Notifications (P01-v1)](docs/handoffs/WEB_PUSH_P01_API_CONTRACT.md)
- [Hợp đồng Thanh toán Tiền mặt Mang đi (B02)](docs/reports/CASH_BACKEND_B02_API_CONTRACT.md)

