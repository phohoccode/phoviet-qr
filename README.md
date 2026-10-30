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
  <a href="#vận-hành-chuẩn-xác--minh-bạch">Vận hành</a> ·
  <a href="#công-nghệ-nền-tảng">Công nghệ</a>
</p>

Phở Việt là ứng dụng web đặt món bằng QR dành cho quán ăn và nhà hàng. Khách tự xem thực đơn, chọn món và theo dõi tiến độ mà không cần cài ứng dụng hay tạo tài khoản. Chủ quán quản lý toàn diện đơn hàng, bàn ăn, thực đơn, báo cáo doanh thu và nhận thông báo tức thì từ một bảng điều khiển tập trung.

## Dành cho khách hàng

| Trải nghiệm Tại bàn | Trải nghiệm Mang đi |
| --- | --- |
| **Quét QR tại bàn:** Hỗ trợ Chế độ QR Nhanh (không cần nhập PIN) hoặc bảo mật qua mã PIN; phiên bàn độc quyền ngăn ngừa quét trùng hoặc xung đột đơn khi bàn đang có khách. | **Quét QR tại quầy:** Mở thực đơn dành riêng cho khách mua mang đi nhanh chóng từ điện thoại. |
| **Xem thực đơn & Tìm kiếm:** Phân loại danh mục rõ ràng, bộ lọc xem "Tất cả", tìm kiếm món ăn nhanh bằng tiếng Việt không dấu kèm hình ảnh trực quan. | **Chọn món & Ghi chú:** Tùy chọn topping, kích cỡ và ghi chú khẩu vị riêng cho từng món ăn. |
| **Gọi món linh hoạt:** Khách có thể gửi đơn đầu tiên và tiếp tục gọi thêm món nhiều đợt trong suốt bữa ăn tại cùng một bàn. | **Linh hoạt thanh toán:** Chuyển khoản tức thì qua VietQR / payOS hoặc Thanh toán tiền mặt tại quầy. |
| **Theo dõi trực tiếp:** Cập nhật trạng thái chế biến thời gian thực, xem tạm tính chi phí và xem lại biên lai thanh toán trong vòng 48 giờ. | **Mã nhận món chính xác:** Nhận số thứ tự và mã nhận hàng ngay khi đơn được thanh toán hợp lệ; theo dõi bếp làm món theo thời gian thực. |

## Dành cho chủ quán

| Phân hệ quản lý | Tính năng nổi bật |
| --- | --- |
| **Đơn hàng & Bếp** | Tiếp nhận và sắp xếp đơn theo thứ tự chấp nhận công bằng (FIFO); cập nhật trạng thái làm món thời gian thực; **xác nhận đã nhận tiền mặt tại quầy** an toàn và đánh dấu hoàn tất giao món. |
| **Bàn ăn & Mã QR** | Quản lý sơ đồ bàn, tạo mới, cấp phát và xoay mã QR định kỳ; chuyển đổi linh hoạt giữa chế độ QR Nhanh và mã PIN bảo vệ; kiểm soát mở/đóng phiên bàn và hóa đơn thanh toán. |
| **Thực đơn điện tử** | Quản lý danh mục, món ăn, biến thể (size, topping), giá bán và tải ảnh món; cập nhật trạng thái phục vụ hoặc đánh dấu tạm hết hàng ngay lập tức. |
| **Báo cáo doanh thu** | Báo cáo thực thu cuối ngày theo múi giờ Việt Nam; phân tích doanh thu và số lượng theo danh mục món; so sánh hiệu quả kênh Tại bàn vs Mang đi; thống kê cơ cấu phương thức thanh toán; tự động cảnh báo chênh lệch đối soát và xuất báo cáo file CSV (UTF-8 BOM). |
| **Vận hành & Cài đặt** | Điều phối tiếp nhận đơn (tạm dừng/mở lại độc lập cho kênh Tại bàn hoặc Mang đi khi quán quá tải); cấu hình cổng thanh toán VietQR; kích hoạt **Thông báo đẩy (Web Push)** khi không mở ứng dụng và **Âm báo nhắc việc thông minh** khi đang làm việc trên bảng điều khiển. |

## Vận hành chuẩn xác & Minh bạch

- **Hàng đợi công bằng (FIFO):** Đơn tại bàn và mang đi được đưa vào một hàng đợi chế biến thống nhất theo thứ tự thời gian chấp nhận thực tế.
- **Phiên bàn độc quyền (Exclusive Table Session):** Thiết bị đặt món đầu tiên giữ quyền xác thực bàn, chống tình trạng khách bàn khác hoặc ngoài quán quét nhầm và can thiệp đơn.
- **Xác nhận thanh toán an toàn:** Khách hàng không thể tự ý chuyển trạng thái đơn sang "Đã thanh toán" (loại trừ hoàn toàn rủi ro gian lận). Đơn hàng chỉ vào bếp khi có xác nhận chuyển khoản ngân hàng thành công hoặc chủ quán xác nhận đã thu đủ tiền mặt tại quầy.
- **Thông báo đẩy không cần mở ứng dụng (Web Push):** Chủ quán nhận cảnh báo đơn mới và yêu cầu thu tiền mặt ngay lập tức trên điện thoại hoặc máy tính ngay cả khi đã đóng trình duyệt (hỗ trợ Desktop, Android và ứng dụng Màn hình chính PWA trên iOS 16.4+).
- **Âm báo & Giọng đọc tiếng Việt:** Tự động phát âm thanh và đọc thông báo nhắc việc bằng giọng tiếng Việt tự nhiên khi chủ quán đang mở tab POS.
- **Mã nhận món đối soát chuẩn:** Khách mang đi nhận mã xác nhận ngắn gọn để nhân viên đối chiếu chính xác trước khi trao món, tránh giao nhầm trong giờ cao điểm.
- **Số liệu doanh thu chuẩn xác:** Bóc tách rành mạch doanh thu thuần, giảm giá, phụ thu và các khoản điều chỉnh; phân loại chính xác 100% món ăn và phương thức thanh toán; tuyệt đối không dùng số liệu ước tính.
- **Bảo toàn lịch sử hóa đơn:** Thông tin món ăn, đơn giá và chi tiết đơn hàng được lưu vết cố định tại thời điểm thanh toán; mọi thay đổi về giá hay xóa món trong thực đơn sau đó đều không ảnh hưởng đến hóa đơn quá khứ.

## Công nghệ nền tảng

- **Giao diện & Trải nghiệm:** Next.js App Router (Turbopack), React 19, Tailwind CSS.
- **Cơ sở dữ liệu & Xác thực:** Supabase PostgreSQL với Row Level Security (RLS), Supabase Auth & Storage.
- **Thanh toán & Thông báo:** payOS / VietQR Open API, Web Push API & W3C Service Worker.
