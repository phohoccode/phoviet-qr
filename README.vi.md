<p align="center">
  <img src="public/social/share-1200x630.png" alt="Biểu ngữ Phở Việt Đặt món bằng QR với điện thoại quét mã QR bên cạnh tô phở" width="100%" />
</p>

<h1 align="center">Phở Việt · Đặt món bằng QR</h1>

<p align="center">
  <strong>Quét mã. Chọn món. Theo dõi đơn theo thời gian thực.</strong><br />
  Nền tảng đặt món QR đa cửa hàng cho Tại bàn và Mang đi, xây dựng trên Next.js, Supabase, payOS/VietQR và Cloudflare Workers.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16.4.6-000000?logo=nextdotjs&logoColor=white" alt="Next.js 16.4.6" />
  <img src="https://img.shields.io/badge/React-19.3.1-149ECA?logo=react&logoColor=white" alt="React 19.3.1" />
  <img src="https://img.shields.io/badge/TypeScript-5.9.3-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5.9.3" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL%2017-3ECF8E?logo=supabase&logoColor=white" alt="Supabase PostgreSQL 17" />
  <img src="https://img.shields.io/badge/Cloudflare%20Workers-vinext-F38020?logo=cloudflare&logoColor=white" alt="Cloudflare Workers với vinext" />
  <img src="https://img.shields.io/badge/License-Unspecified%20(private)-lightgrey" alt="Chưa chỉ định giấy phép" />
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>Tiếng Việt</strong>
</p>

<p align="center">
  <a href="https://phoviet.work">Trang web</a> ·
  <a href="#tính-năng-chính">Tính năng</a> ·
  <a href="#tổng-quan-kiến-trúc">Kiến trúc</a> ·
  <a href="#bắt-đầu-nhanh">Bắt đầu nhanh</a> ·
  <a href="#triển-khai">Triển khai</a> ·
  <a href="docs/README.md">Tài liệu</a>
</p>

---

## Tổng quan

**Phở Việt QR Ordering** (`qr-ordering-pv`) là ứng dụng web full-stack giúp quán ăn, quán cà phê và nhà hàng vận hành đặt món bằng mã QR cho cả hai kênh **Tại bàn** và **Mang đi**. Khách chỉ cần quét QR để xem thực đơn, tùy chọn món, thanh toán và theo dõi tiến độ ngay trên trình duyệt điện thoại—không cần cài ứng dụng hay tạo tài khoản. Chủ quán quản lý đơn hàng, bàn ăn, thực đơn, thanh toán VietQR và doanh thu trên một bảng điều khiển tập trung; nhân viên bếp xử lý đơn trực tiếp trên màn hình KDS; và quản trị viên nền tảng quản lý nhiều cửa hàng từ bảng điều khiển `/admin`.

### Điểm nổi bật

- **Giá bán và thanh toán xác thực phía máy chủ:** Đơn giá, tổng tiền (số nguyên VND), số thứ tự FIFO và trạng thái thanh toán đều được tính toán và kiểm chứng trong transaction PostgreSQL và service phía server—không tin tưởng dữ liệu do client gửi lên.
- **Phiên bàn độc quyền chống xung đột:** Hỗ trợ `PIN_REQUIRED`, `QR_QUICK` và `QR_QUICK_WITH_LOCATION` nhằm ngăn chặn quét nhầm hoặc tranh chấp phiên khi bàn đang có khách.
- **Một hàng đợi FIFO công bằng:** Đơn tại bàn và đơn mang đi đã xác nhận thanh toán được cấp số thứ tự chung theo cửa hàng và ngày kinh doanh (`Asia/Ho_Chi_Minh`) bằng row lock trong PostgreSQL.
- **Sẵn sàng đa cửa hàng:** Hỗ trợ 5 mẫu loại hình (`pho_noodle`, `cafe_tea`, `rice_bistro`, `hotpot_grill`, `custom`), phân khu bếp động, lưu trữ thông tin payOS mã hóa theo từng quán và khóa truy cập khi quán bị tạm ngưng.
- **Triển khai linh hoạt:** Hỗ trợ **Cloudflare Workers** qua [`vinext`](https://github.com/cloudflare/vinext) (đã cấu hình cho `phoviet.work`), **Docker** standalone Node.js và lịch cron **Vercel**.

---

## Tính năng chính

> **Quy ước trạng thái:** **Có sẵn** (trên `main`)

| Đối tượng | Tính năng | Trạng thái |
| --- | --- | --- |
| **Khách hàng** | Quét QR xem thực đơn Tại bàn & Mang đi, lọc danh mục, tìm kiếm tiếng Việt không dấu, chọn biến thể/topping, ghi chú và giỏ hàng lưu local có kiểm tra lại với server khi gửi đơn | Có sẵn |
| **Khách hàng** | Vào bàn theo chế độ `PIN_REQUIRED`, `QR_QUICK`, `QR_QUICK_WITH_LOCATION`; gọi thêm nhiều lượt trong cùng phiên; theo dõi tiến độ trực tiếp và xem hóa đơn bất biến sau thanh toán | Có sẵn |
| **Khách hàng** | Thanh toán Mang đi qua **payOS / VietQR** (hỗ trợ gia hạn link thanh toán & đồng bộ hủy payOS) hoặc **gửi yêu cầu thanh toán tiền mặt tại quầy** | Có sẵn |
| **Chủ quán** | Hàng đợi FIFO phân trang theo cursor (`P02`), đồng bộ delta, chuyển trạng thái (`accepted` → `preparing` → `ready` → `completed`) và hủy đơn tại bàn có kiểm tra version (`C01`) | Có sẵn |
| **Chủ quán** | Tạo đơn tại bàn hộ khách trên phiên đang mở, xác nhận thu tiền mặt tại quầy và đối soát đơn tiền mặt mang đi | Có sẵn |
| **Chủ quán** | Quản lý bàn và vòng đời mã QR (tạo, xoay mã, lưu trữ/tái sử dụng tên bàn, xem/xoay PIN 6 số, đóng bàn trống, thanh toán cuối phiên bằng VietQR hoặc máy tính tiền thừa, in hóa đơn nhiệt) | Có sẵn |
| **Chủ quán** | Quản lý danh mục, món, biến thể và ảnh món với nén WebP phía client (`browser-image-compression`), xác thực nghiêm ngặt phía server và dọn ảnh mồ côi định kỳ | Có sẵn |
| **Chủ quán** | Báo cáo doanh thu ngày (`Asia/Ho_Chi_Minh`) theo kênh, danh mục, phương thức thanh toán; cảnh báo chênh lệch đối soát và xuất CSV | Có sẵn |
| **Chủ quán** | Điều phối tiếp nhận đơn theo kênh, cấu hình hồ sơ/logo quán, chuyển khoản ngân hàng và PWA manifest động | Có sẵn |
| **Chủ quán** | Tùy chọn **Web Push** (VAPID + `public/sw.js`) báo đơn mới khi đóng trình duyệt (cần bật `WEB_PUSH_ENABLED=true` và chạy dispatcher/cron) | Có sẵn |
| **Bếp (KDS)** | Màn hình bếp chuyên dụng (`/kitchen/display`) phân luồng theo trạm động, chế độ tổng hợp/chi tiết phiếu, đánh dấu phục vụ theo trạm, Realtime và chuông/giọng đọc | Có sẵn |
| **Quản trị nền tảng** | Bảng điều khiển `/admin` tạo/quản lý nhiều cửa hàng, cấp tài khoản Chủ quán & KDS, seed dữ liệu mẫu, quản lý khóa payOS mã hóa theo từng quán, tạm ngưng/kích hoạt quán và thống kê tổng quan | Có sẵn |
| **Edge Runtime** | Chuyển đổi sang Cloudflare Workers với `vinext`, binding `IMAGES`, gửi Web Push qua `fetch` và Worker Cron Triggers | Có sẵn |

---

## Hình ảnh giao diện

<p align="center">
  <img src="public/images/customer-menu-ui.webp" alt="Giao diện chi tiết món ăn trên điện thoại hiển thị ảnh món, giá VND, ô ghi chú, nút tăng giảm số lượng và thêm vào giỏ" width="320" />
</p>

<p align="center">
  <sub>Ảnh giao diện thực tế từ <code>public/images/customer-menu-ui.webp</code>. Các ảnh chụp màn hình desktop của Dashboard, KDS và Super Admin chưa được bổ sung vào repository.</sub>
</p>

---

## Tổng quan kiến trúc

```mermaid
flowchart TB
    subgraph Clients["Trình duyệt & PWA"]
        C["Khách hàng (/q/[code], /order/[id])"]
        O["Chủ quán (/dashboard)"]
        K["Màn hình bếp (/kitchen/display)"]
        A["Super Admin (/admin)"]
    end

    subgraph App["Tầng ứng dụng (Next.js 16 App Router)"]
        R["72 API Route Handlers (/api/**)"]
        S["Domain Services (src/server/**)"]
        W["Tác vụ nền (Cron / Push Worker)"]
    end

    subgraph Data["Supabase Backend"]
        PG[("PostgreSQL 17 (70 migrations, RLS, RPCs)")]
        AUTH["Supabase Auth (Owner / KDS / Admin)"]
        ST["Supabase Storage (menu-images)"]
        RT["Supabase Realtime (Private Broadcast)"]
    end

    PAY["payOS / VietQR API"]
    PUSH["Web Push Services (FCM / Mozilla / Apple / WNS)"]

    C & O & K & A -->|HTTPS cùng nguồn| R
    R --> S
    W --> S
    S -->|RPC & Transaction| PG
    S --> AUTH
    S --> ST
    PG -->|Outbox Events| RT
    RT -.->|Tín hiệu cập nhật| O & K
    S <-->|Tạo / Xác minh / Hủy| PAY
    PAY -->|Webhook có chữ ký| R
    W -->|Push mã hóa RFC 8291| PUSH
```

Xem chi tiết ranh giới module, bảo mật, luồng FIFO và mô hình triển khai Cloudflare Workers / Node.js tại **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

---

## Công nghệ nền tảng

| Tầng | Công nghệ |
| --- | --- |
| **Framework & UI** | Next.js `16.4.6` (App Router), React `19.3.1`, TypeScript `5.9.3`, Tailwind CSS `4.3.3`, `lucide-react` `1.61.0` |
| **Kiểm tra dữ liệu** | Zod `4.6.7` |
| **Backend & Dữ liệu** | Supabase PostgreSQL 17 (RLS, SQL RPCs, `pg_cron`), Supabase Auth (`@supabase/ssr` `0.12.7`), Supabase Storage, Supabase Realtime (`@supabase/supabase-js` `2.118.0`) |
| **Thanh toán & QR** | payOS (`@payos/node` `2.0.5`), logo ngân hàng VietQR, `qrcode` `1.5.4` |
| **Xử lý ảnh** | Client: `browser-image-compression` `2.0.2` · Server (Node.js): `sharp` `0.35.5` · Server (Cloudflare Workers): binding `IMAGES` |
| **Thông báo** | `web-push` `3.6.7` + W3C Service Worker (`public/sw.js`) + âm báo trình duyệt |
| **Triển khai Edge** | `vinext` `1.4.9`, `@vinext/cloudflare` `1.5.1`, `@cloudflare/vite-plugin` `2.2.3`, Vite `8.4.6`, `cf` `1.4.0` |
| **Kiểm thử & Lint** | Vitest `5.0.5`, Playwright `1.64.1`, ESLint `9.39.5` (`eslint-config-next` `16.4.6`) |

---

## Yêu cầu hệ thống

- **Node.js:** `>= 22.13.1 < 23` (theo `package.json` & `.nvmrc` cho Next.js/Docker; **công cụ `cf` CLI của Cloudflare yêu cầu Node.js `>= 22.19.0`**)
- **npm:** `>= 10.9.2 < 11`
- **Supabase:** Supabase CLI local (cần Docker) để chạy test DB/integration, hoặc project Supabase Cloud đã áp dụng migrations
- **Windows + `workerd` local:** Microsoft Visual C++ Redistributable (`x64`) bản mới nhất

---

## Bắt đầu nhanh

### 1. Tải mã nguồn và cài đặt phụ thuộc

```bash
git clone https://github.com/phohoccode/PhoViet-QR.git
cd PhoViet-QR
npm ci
```

### 2. Tạo file biến môi trường

```powershell
Copy-Item .env.example .env.local
```

Điền các khóa Supabase, khóa mã hóa phiên bàn/PIN/pickup và thông tin payOS/Web Push (tùy chọn). Xem chi tiết tại **[docs/CONFIGURATION.md](docs/CONFIGURATION.md)**.

### 3. Khởi động Supabase local (tùy chọn nếu dùng Supabase Cloud)

```bash
npm run supabase:start
npm run db:migrate
npm run db:seed
```

### 4. Chạy môi trường phát triển

- **Next.js (mặc định):** `npm run dev` (cổng `3000`, tự động chạy bootstrap và khởi động Push worker local khi `WEB_PUSH_ENABLED=true`)
- **Cloudflare Workers (`vinext`, cần Node.js `>= 22.19.0`):** `npm run dev:vinext`

Các đường dẫn chính: `/` (trang chủ), `/q/[code]` (đặt món QR), `/order/[id]` (theo dõi đơn), `/login` & `/dashboard` (chủ quán), `/kitchen/display` (màn hình bếp), `/admin/login` & `/admin` (quản trị nền tảng), `/api/health` (kiểm tra liveness).

---

## Kiểm thử

| Lệnh | Phạm vi |
| --- | --- |
| `npm run typecheck` | Kiểm tra kiểu tĩnh TypeScript (`next typegen && tsc --noEmit`) |
| `npm run lint` | Kiểm tra ESLint (`--max-warnings=0`) |
| `npm run test:auth` | Kiểm thử xác thực, phân quyền và bảo mật API (`tests/auth/`) |
| `npx vitest run --config tests/unit/vitest.config.mts` | Unit test domain, crypto, payOS, push, ảnh và adapter Cloudflare |
| `npx vitest run --config tests/ui/vitest.config.mts` | Kiểm thử giao diện và state (`tests/ui/`) |
| `npm run test:db` | Kiểm thử cơ sở dữ liệu trên Supabase local (`tests/db/`) |
| `npx vitest run --config tests/integration/vitest.config.mts` | Kiểm thử tích hợp đầy đủ trên Supabase local (`tests/integration/`) |
| `npm run test:http` | Smoke test HTTP local (`tests/db/http-smoke.mjs`) |
| `npm run test:realtime:browser` | Kiểm thử trình duyệt Playwright cho Realtime |

---

## Triển khai

| Môi trường | Cấu hình | Hướng dẫn |
| --- | --- | --- |
| **Cloudflare Workers (`vinext` + `cf`)** | `cloudflare.config.ts`, `vite.config.ts`, `worker/index.ts` | [docs/CLOUDFLARE_DEPLOY.md](docs/CLOUDFLARE_DEPLOY.md) |
| **Docker (Standalone Node.js)** | `Dockerfile`, `compose.production.yaml`, `compose.push.yaml` | [docs/deployment/DOCKER_PRODUCTION.md](docs/deployment/DOCKER_PRODUCTION.md) |
| **VPS có sẵn Nginx** | `nginx/phoviet.conf.example` | [docs/DEPLOY_NGINX_EXISTING_VPS.md](docs/DEPLOY_NGINX_EXISTING_VPS.md) |
| **Vercel Cron** | `vercel.json` | Lập lịch `/api/internal/menu-images/cleanup` và `/api/internal/payments/reconcile` |

> Sau khi gắn tên miền production, cần cập nhật **Supabase Auth** (`Site URL`, `Redirect URLs`) và **payOS Webhook URL** (`https://<ten-mien>/api/webhooks/payments/payos`).

---

## Tài liệu

- **[docs/README.md](docs/README.md)** — Mục lục tài liệu đầy đủ (phân loại tài liệu hiện hành và lịch sử)
- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — Kiến trúc hiện tại, sơ đồ Mermaid và ranh giới bảo mật
- **[docs/API_REFERENCE.md](docs/API_REFERENCE.md)** — Danh mục 72 API route handlers
- **[docs/CONFIGURATION.md](docs/CONFIGURATION.md)** — Tham chiếu biến môi trường và keyring mã hóa
- **[docs/CLOUDFLARE_DEPLOY.md](docs/CLOUDFLARE_DEPLOY.md)** — Hướng dẫn triển khai Cloudflare Workers
- **[docs/ROADMAP.md](docs/ROADMAP.md)** — Lộ trình và giới hạn hiện tại
- **[CHANGELOG.md](CHANGELOG.md)** — Lịch sử thay đổi (Keep a Changelog)
- **[DEVELOPMENT.md](DEVELOPMENT.md)** — Hướng dẫn phát triển local

---

## Đóng góp, Bảo mật & Giấy phép

- **Đóng góp:** [CONTRIBUTING.md](CONTRIBUTING.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
- **Bảo mật:** [SECURITY.md](SECURITY.md) (không đăng lỗ hổng, khóa bí mật hoặc thông tin nhạy cảm lên issue công khai)
- **Hỗ trợ:** [SUPPORT.md](SUPPORT.md)
- **Thông báo bên thứ ba:** [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
- **Giấy phép:** Hiện **chưa có file `LICENSE`** trong repository và `package.json` đặt `"private": true`. Cho tới khi chủ dự án chọn và bổ sung giấy phép chính thức, mọi quyền mặc định được bảo lưu và không nên xem đây là mã nguồn mở hoặc phân phối lại khi chưa có sự cho phép.
