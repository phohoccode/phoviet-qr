# Hướng Dẫn Phát Triển & Kiểm Thử — Phở Việt QR Ordering

Tài liệu dành cho kỹ sư phát triển và kiểm thử hệ thống Phở Việt QR Ordering.

---

## 1. Yêu cầu Môi trường

- **Node.js:** `>= 22.13.1 < 23` (nhánh Node 22 LTS; `cf` CLI cho Cloudflare Workers yêu cầu `>= 22.19.0`)
- **npm:** `>= 10.9.2 < 11` (nhánh npm 10)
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
- Lệnh này chạy bootstrap khởi động, khởi chạy Next.js và **tự động khởi động dispatcher Web Push local khi `WEB_PUSH_ENABLED=true`**. Mở bảng điều khiển chủ quán tại [http://localhost:3000/login](http://localhost:3000/login), màn hình bếp tại [http://localhost:3000/kitchen/display](http://localhost:3000/kitchen/display), và Super Admin tại [http://localhost:3000/admin/login](http://localhost:3000/admin/login).
- Để phát triển trên runtime **Cloudflare Workers** (`vinext`, yêu cầu Node.js `>= 22.19.0`), chạy `npm run dev:vinext`.

### 2.3. Chạy dispatcher Web Push ở local

Nút **Gửi thông báo thử** xếp một job bền vững vào database; dispatcher gửi job tới Push provider. `npm run dev` tự khởi động dispatcher khi `WEB_PUSH_ENABLED=true`. Nếu chạy `next dev` trực tiếp, hãy dùng terminal thứ hai:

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

# 3. Chạy các bộ kiểm thử không cần DB
npm run test:auth
npx vitest run --config tests/unit/vitest.config.mts
npx vitest run --config tests/ui/vitest.config.mts

# 4. Kiểm thử database & tích hợp (cần Supabase local)
npm run supabase:start
npm run db:migrate
npm run test:db
npx vitest run --config tests/integration/vitest.config.mts

# 5. Kiểm tra biên dịch sản phẩm
npm run build
# Cloudflare Workers (Node >= 22.19.0):
npm run build:vinext
```

---

## 4. Tài liệu Kỹ thuật & Hợp đồng API

- [Mục lục tài liệu đầy đủ](docs/README.md)
- [Kiến trúc hiện tại (đa cửa hàng & Cloudflare Workers)](docs/ARCHITECTURE.md)
- [Danh mục 72 API endpoints](docs/API_REFERENCE.md)
- [Tham chiếu biến môi trường & keyring](docs/CONFIGURATION.md)
- [Hướng dẫn triển khai Cloudflare Workers](docs/CLOUDFLARE_DEPLOY.md)
- [Kiến trúc MVP ban đầu (lưu trữ)](ARCHITECTURE.md)
- [API và mô hình dữ liệu](docs/contracts/API_CONTRACT_V1.md)
- [Hợp đồng Web Push Notifications (P01-v1)](docs/handoffs/WEB_PUSH_P01_API_CONTRACT.md)
- [Hợp đồng Thanh toán Tiền mặt Mang đi (B02)](docs/reports/CASH_BACKEND_B02_API_CONTRACT.md)

