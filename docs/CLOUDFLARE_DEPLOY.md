# Triển khai Phở Việt QR Ordering lên Cloudflare Workers (`vinext`)

Dự án đã được cấu hình chạy song song trên **Cloudflare Workers** thông qua [`vinext`](https://github.com/cloudflare/vinext), `@cloudflare/vite-plugin` v2 và `cf` CLI (`cloudflare.config.ts`), trong khi vẫn giữ nguyên toàn bộ quy trình phát triển/test hiện tại trên Node.js.

## Kiến trúc trên Cloudflare Workers

| Thành phần | Trước đây (Node / Docker / Vercel) | Trên Cloudflare Workers |
| --- | --- | --- |
| Runtime & Build | Next.js standalone (`next build`) | `vinext` + Vite 8 + `@cloudflare/vite-plugin` (`npm run build:vinext`) |
| Tối ưu ảnh (`next/image`) | Next.js Image Optimizer | `@vinext/cloudflare` `imagesOptimizer()` + binding `IMAGES` |
| Chuẩn hóa ảnh upload (`sharp`) | `src/server/images/processor.ts` (`sharp`) | `src/server/images/processor.cloudflare.ts` (Cloudflare Images binding `IMAGES`, tự động alias qua `vite.config.ts`) |
| Web Push (`web-push`) | `node:https` + DNS pinning (`node:dns/promises`) + Docker worker 5s | `fetch(..., { redirect: "manual" })` với allowlist host FCM/Mozilla/Apple/Windows + Cron Trigger mỗi phút |
| Cron jobs | `vercel.json` (`/api/internal/...`) | `worker/index.ts` `scheduled()` + `triggers.scheduled()` trong `cloudflare.config.ts` (`* * * * *` và `0 3 * * *`) |
| Client IP | `x-forwarded-for` (`TRUST_PROXY_IP`) | Ưu tiên `cf-connecting-ip` trên Cloudflare Workers |
| Giám sát | Container logs | Cloudflare Workers Logs & Traces (`observability.enabled` + `observability.traces.enabled`) |

## Yêu cầu môi trường máy phát triển

1. **Node.js `>= 22.19.0`** (yêu cầu bắt buộc của `cf` CLI và `miniflare` v5).
   - Trên máy có `nvm`, nâng cấp nhánh Node 22 lên bản mới nhất (`>= 22.19.0`) hoặc chuyển sang bản Node mới hơn trước khi chạy các lệnh `*:vinext` / `cf`.
2. **Trên Windows — Microsoft Visual C++ Redistributable (x64 bản mới nhất)**:
   - `workerd` yêu cầu bản VC++ Redistributable 2015–2022 (`vcruntime140.dll` mới). Nếu gặp lỗi `access violation (#0xc0000005)` khi chạy `cf` hoặc `vite dev`/`vite build`, cài bản mới nhất tại:
     https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist
     hoặc qua `winget`:
     ```powershell
     winget install Microsoft.VCRedist.2015+.x64
     ```

## Kiểm thử Local trên Cloudflare Runtime

```bash
# 1. Sinh type cho Cloudflare bindings (.cloudflare/types)
npx cf workers types

# 2. Chạy dev server trên workerd (http://localhost:3001)
npm run dev:vinext

# 3. Build production và chạy preview local trên workerd
npm run build:vinext
npm run start:vinext
```

> Lưu ý biến môi trường local: các secret khai báo bằng `bindings.secret()` trong `cloudflare.config.ts` tự động được Miniflare nạp từ `.env.local` (hoặc `.dev.vars`) khi chạy `dev:vinext` và `start:vinext`. Không commit secrets lên Git.

> Kích thước bundle production đã đo thực tế: ~3.39 MB chưa nén (~0.91 MB gzip), nằm gọn trong giới hạn Cloudflare Workers (3 MiB gzip ở gói Free, 10 MiB gzip ở gói Paid).

## Các bước Deploy lên tài khoản Cloudflare

### 1. Đăng nhập Cloudflare CLI

```bash
npx cf auth login
npx cf auth whoami
```

Nếu triển khai qua CI/CD, đặt biến môi trường `CLOUDFLARE_API_TOKEN` và `CLOUDFLARE_ACCOUNT_ID` (hoặc đặt `accountId` ở cấp cao nhất trong `cloudflare.config.ts`).

### 2. Bật Cloudflare Images cho tài khoản

Worker sử dụng binding `IMAGES` (`bindings.images()`) cho cả `next/image` và chuẩn hóa ảnh upload thực đơn/logo quán. Đảm bảo tài khoản Cloudflare đã kích hoạt **Cloudflare Images / Image Transformations**.

### 3. Cấu hình biến môi trường & Secrets cho Production

Tuyệt đối **không** ghi secrets vào `cloudflare.config.ts`. Chuẩn bị file `.env.cloudflare.production` (chứa các biến từ `.env.example`, **không commit lên Git**) gồm:

- **Supabase:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- **Crypto keyrings:** `TABLE_SESSION_ENCRYPTION_KEYS`, `TABLE_SESSION_ACTIVE_KEY_ID`, `TABLE_PIN_HMAC_KEYS`, `TABLE_PIN_ACTIVE_HMAC_KEY_ID`, `PICKUP_ENCRYPTION_KEYS`, `PICKUP_ACTIVE_ENCRYPTION_KEY_ID`, `PICKUP_HMAC_KEYS`, `PICKUP_ACTIVE_HMAC_KEY_ID`
- **Canonical URLs & Bảo mật:** `APP_ORIGIN`, `APP_BASE_URL`, `SECURITY_DEPLOYMENT_ENV=production`, `SECURITY_HSTS_ENABLED=true` (sau khi xác minh HTTPS trên custom domain), `SECURITY_CSP_ENFORCE`
- **payOS:** `PAYOS_CLIENT_ID`, `PAYOS_STORE_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`, `PAYOS_ACCOUNT_NUMBER`, `PAYMENT_RETURN_ORIGIN`, `PAYMENT_RECONCILE_SECRET`, `PAYMENT_CREDENTIALS_ENCRYPTION_KEYS`, `PAYMENT_CREDENTIALS_ACTIVE_KEY_ID`
- **Internal / Cron:** `CRON_SECRET`
- **Web Push (nếu bật `WEB_PUSH_ENABLED=true`):** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_KEY_ID`, `VAPID_SUBJECT`, `WEB_PUSH_ENCRYPTION_KEYS`, `WEB_PUSH_ACTIVE_ENCRYPTION_KEY_ID`, `WEB_PUSH_DISPATCH_SECRET`

> Lưu ý: các biến `NEXT_PUBLIC_*` cần có sẵn trong môi trường tại bước **build** (`npm run build:vinext`) để Vite inline vào client bundle, đồng thời các biến server secrets cần được nạp lên Worker:
> - Nạp hàng loạt khi deploy bằng `cf`: `npx cf deploy --secrets-file .env.cloudflare.production`
> - Hoặc nạp lẻ từng secret bằng Wrangler: `npx wrangler secret put <SECRET_NAME> --name qr-ordering-pv`

### 4. Build và Deploy

```bash
# Kiểm tra trước (dry-run)
npx @vinext/cloudflare deploy --dry-run

# Build & Deploy chính thức
npm run deploy:vinext
```

### 5. Hậu kiểm sau khi gắn Custom Domain

1. **Custom Domain:** Gắn domain thật trong Cloudflare Dashboard (hoặc khai báo `triggers.fetch` / `domains` trong `cloudflare.config.ts`).
2. **Supabase Auth:** Cập nhật `Site URL` và `Redirect URLs` sang domain Cloudflare mới.
3. **payOS Webhook:** Cập nhật URL webhook thanh toán sang `https://<your-domain>/api/webhooks/payments/payos`.
4. **Kiểm tra Cron & Logs:** Theo dõi log thực thi cron (`cron.payments_reconcile.ok`, `cron.push_dispatch.ok`, `cron.menu_images_cleanup.ok`) trong Cloudflare Dashboard → Workers → `qr-ordering-pv` → **Observability / Logs** hoặc bằng `npx wrangler tail qr-ordering-pv`.
5. **Tối ưu độ trễ DB (tùy chọn):** Nếu Supabase đặt ở khu vực cụ thể (ví dụ Singapore `ap-southeast-1`), cân nhắc thêm `placement: { mode: "smart" }` (hoặc `placement: { region: "..." }`) vào `defineWorker` trong `cloudflare.config.ts` để giảm độ trễ các truy vấn tuần tự.
