<p align="center">
  <img src="public/social/share-1200x630.png" alt="Phở Việt — Quét QR, xem thực đơn và đặt món" width="100%" />
</p>

<h1 align="center">Phở Việt · Đặt món bằng QR</h1>

<p align="center">
  <strong>Quét mã. Chọn món. Theo dõi đơn ngay trên điện thoại.</strong><br />
  Phục vụ tại bàn và bán mang đi trong cùng một hệ thống.
</p>

<p align="center">
  <a href="#dành-cho-khách-hàng">Khách hàng</a> ·
  <a href="#dành-cho-chủ-quán">Chủ quán</a> ·
  <a href="#chạy-dự-án">Chạy dự án</a> ·
  <a href="#tài-liệu">Tài liệu</a>
</p>

Phở Việt là ứng dụng web đặt món bằng QR dành cho quán ăn. Khách tự xem thực đơn, chọn món và theo dõi tiến độ mà không cần cài ứng dụng hay tạo tài khoản. Chủ quán quản lý đơn hàng, bàn, thực đơn và việc nhận đơn từ một bảng điều khiển.

## Dành cho khách hàng

| Tại bàn | Mang đi |
| --- | --- |
| Quét QR tại bàn: hỗ trợ **Chế độ QR Nhanh (không cần nhập PIN)** hoặc mã PIN bảo mật; khóa phiên độc quyền tránh xung đột khi bàn đang sử dụng | Quét QR hoặc mở liên kết dành cho khách mang đi |
| Xem thực đơn trực quan với tùy chọn **"Tất cả"** và phân loại danh mục; tìm kiếm món ăn nhanh bằng tiếng Việt không dấu | Chọn món, thêm ghi chú và thanh toán trực tuyến qua payOS / VietQR |
| Chọn món, tùy chọn topping và gửi đơn; gọi thêm món nhiều đợt trong cùng một phiên bàn | Nhận mã nhận món và số thứ tự ngay sau khi hệ thống xác nhận thanh toán thành công |
| Theo dõi tiến độ chế biến thời gian thực, xem tạm tính và xem lại biên lai trong 48 giờ sau khi thanh toán | Theo dõi tiến độ làm món và dùng mã xác nhận để nhận hàng chuẩn xác |

## Dành cho chủ quán

| Khu vực | Chức năng |
| --- | --- |
| **Đơn hàng** | Xử lý đơn theo thứ tự chấp nhận (FIFO), cập nhật trạng thái chế biến thời gian thực và xác nhận hoàn tất giao món. |
| **Bàn & QR** | Tạo bàn, cấp/xoay mã QR, chuyển đổi linh hoạt giữa chế độ bảo mật PIN và **QR Nhanh không cần PIN**; quản lý phiên và thanh toán đóng bàn. |
| **Thực đơn** | Quản lý danh mục, món ăn, biến thể, giá và ảnh tải lên; bật/tắt phục vụ hoặc đánh dấu hết hàng ngay lập tức. |
| **Báo cáo doanh thu** | Báo cáo thực thu cuối ngày theo múi giờ Việt Nam; phân tích doanh thu và sản lượng theo từng danh mục món; so sánh kênh Tại bàn vs Mang đi; cơ cấu phương thức thanh toán; cảnh báo đối soát chênh lệch và hỗ trợ xuất báo cáo file CSV (UTF-8 BOM). |
| **Cài đặt & Vận hành** | Kiểm soát tiếp nhận đơn (tạm dừng/mở lại riêng biệt cho Tại bàn hoặc Mang đi khi quán quá tải); cấu hình thông báo bằng giọng nói (Voice Notifications). |

## Đặt món rõ ràng, vận hành nhất quán

- **Một hàng đợi chung:** đơn tại bàn và mang đi được xử lý theo thứ tự chấp nhận của hệ thống.
- **Phiên bàn độc quyền (Exclusive Table Session):** thiết bị gửi đơn đầu tiên xác thực phiên bàn, ngăn ngừa tình trạng quét trùng hoặc can thiệp đơn từ khách ngoài bàn.
- **Xác nhận tiền trước khi làm:** đơn mang đi chỉ vào hàng đợi sau khi backend xác nhận thanh toán hợp lệ.
- **Nhận đúng đơn:** khách mang đi dùng mã nhận món để chủ quán xác minh khi giao hàng.
- **Số liệu doanh thu chuẩn xác:** bóc tách rõ ràng giảm giá, phụ thu, hoàn tiền và cảnh báo món chưa phân loại; tuyệt đối không dùng số liệu ước tính.
- **Giữ nguyên hóa đơn cũ:** thông tin món và giá được lưu tại thời điểm đặt; cập nhật thực đơn không thay đổi lịch sử.

## Công nghệ

Next.js App Router · React · TypeScript · Tailwind CSS · Supabase PostgreSQL, Auth & Storage · payOS.

## Chạy dự án

Cần **Node.js 22.13.1 trở lên trong nhánh 22**, **npm 10.9.2 trở lên trong nhánh 10** và một Supabase project đã cấu hình. Cài đặt trên PowerShell:

```powershell
npm ci
Copy-Item .env.example .env.local
```

Điền cấu hình Supabase, tài khoản chủ quán và các khóa theo [.env.example](.env.example). Cấu hình payOS khi sử dụng thanh toán mang đi. Sau đó chạy:

```powershell
npm run dev
```

Ứng dụng mở tại [localhost:3000](http://localhost:3000); chủ quán đăng nhập tại [/login](http://localhost:3000/login). Luồng khách hàng bắt đầu từ QR được tạo trong bảng điều khiển. Áp dụng các [migration](supabase/migrations) theo thứ tự trên Supabase project trước khi sử dụng các tính năng tương ứng.

Chi tiết thiết lập: [Supabase local](docs/integration/P1_C03_PHASE2_READINESS.md) · [Khởi tạo chủ quán](docs/integration/P1_C02_AUTH_HANDOFF.md) · [Storage và upload ảnh](docs/reports/OWNER_HF01_CODEX_REPORT.md).

## Tài liệu

- [Yêu cầu sản phẩm](PRD.md)
- [Kiến trúc hệ thống](ARCHITECTURE.md)
- [API và dữ liệu](docs/contracts/API_CONTRACT_V1.md)
- [Quản lý bàn, thực đơn và ảnh món](docs/contracts/OWNER_HF01_CONTRACT.md)
- [Biên lai sau khi đóng phiên](docs/contracts/P5_CLOSED_SESSION_RECEIPTS.md)
