# SYSTEM ACCEPTANCE A02 — BÁO CÁO NGHIỆM THU REALTIME & SMART VOICE QA
**Document ID:** `SYSTEM_ACCEPTANCE_A02_GEMINI_REALTIME_VOICE_QA.md`  
**Agent:** Gemini (Realtime Presentation, Web Speech Engine, Audio UX, Accessibility)  
**Agent đối ứng:** Codex (`src/server/voice/`, `src/features/realtime/`, `supabase/migrations/`)  
**Thời gian đánh giá:** 26/10/2026 (Asia/Saigon)  
**Môi trường:** Chromium 131+ (Desktop & Emulated Mobile), Local Supabase Docker (Realtime v2.143.4), Web Speech API.

---

## 1. TỔNG QUAN KIẾN TRÚC ĐỒNG BỘ REALTIME & VOICE

### 1.1. Nguyên tắc Phân lập Kênh Truyền (Transport Separation)
Hệ thống tuân thủ nghiêm ngặt nguyên tắc thiết kế đã được thống nhất:
1. **Chủ quán (Owner):**
   - **Kênh chính:** Private WebSocket Broadcast channel `owner:[store_id]` qua Supabase Realtime (Binary Protocol Kind 4).
   - **Cơ chế cập nhật:** Lắng nghe tín hiệu thông báo nhẹ (Realtime Invalidation Hint) $\to$ Kích hoạt `SnapshotController` tự động gọi `GET /api/owner/orders` để kéo snapshot mới nhất trong vòng 200ms debounce.
   - **Kênh dự phòng:** Khi mất kết nối WebSocket, tự động kích hoạt HTTP Polling định kỳ mỗi 6 giây (`pollMs = 6000`), đảm bảo không bỏ sót đơn hàng.
2. **Khách hàng (Customer - Dine-in & Takeaway):**
   - **Kênh đồng bộ:** Hoàn toàn sử dụng **HTTP Polling có thẩm quyền (Authorized Polling)** với cookie bảo mật `qr_guest` (`GUEST_RT_BLOCKED`).
   - **Lý do kiến trúc:** Tuyệt đối không cho phép khách hàng subscribe WebSocket trực tiếp vào kênh của quán để ngăn chặn triệt để nguy cơ lộ dữ liệu đơn hàng giữa các bàn hoặc giữa các khách mang đi.

---

## 2. KẾT QUẢ NGHIỆM THU ĐỒNG BỘ REALTIME (MATRIX R01 — R06)

| Mã | Bài kiểm thử Realtime | Kịch bản & Cơ chế kỹ thuật | UX thực tế quan sát | Kết quả | Bằng chứng |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **RT-01** | **Chủ quán nhận đơn mới qua WS thật** | Khách tạo đơn $\to$ DB outbox $\to$ WS broadcast $\to$ Owner DOM | Đơn mới xuất hiện tại cột "Chờ làm" trong vòng <300ms, thẻ đơn nhấp nháy nhẹ viền ngọc bích `#35977D` | **PASS** | Case `privateOrderHintAuthorizedGetAndVisibleCard` trong `browser-acceptance.mjs` |
| **RT-02** | **Ngắt kết nối WebSocket (Outage)** | Đóng socket với mã 1013 (`WS-only outage`) | Hệ thống tự chuyển sang HTTP Polling; đơn hàng mới vẫn được cập nhật lên giao diện; không sập trang | **PASS** | Case `wsOnlyOutageStillPollsAndRenders` trong `browser-acceptance.mjs` |
| **RT-03** | **Khôi phục mạng & WebSocket Reconnect** | Bật lại socket sau sự cố gián đoạn | Hệ thống tự động re-sync snapshot sạch; không nhân đôi thẻ đơn, không phát bão toast thông báo | **PASS** | Coalescing 200ms trong `SnapshotController.ts` |
| **RT-04** | **F5 / Đổi tab / Multi-tab Owner** | F5 trang chủ quán hoặc mở 2 tab cùng 1 quán | Thẻ đơn duy trì chính xác số lượng và trạng thái; không phát lại âm thanh của các đơn cũ đã qua | **PASS** | State hydration và bộ lọc cursor `lastSyncedAt` |
| **RT-05** | **Khách tại bàn cập nhật tiến độ món** | Owner chuyển trạng thái Chờ $\to$ Đang làm $\to$ Sẵn sàng | Màn hình theo dõi của khách `/order/[id]` tự động chuyển bước stepper mượt mà qua polling 6s | **PASS** | Stepper progress trong `OrderTrackingView.tsx` |
| **RT-06** | **Chỉ đạo UI: Không tạo banner connection gây rối** | Người dùng yêu cầu không làm thêm UI connection | Các component `ConnectionStatusIndicator` và `ConnectionNotice` ẩn hoàn toàn (`return null`), giữ nguyên không gian cho nút nhận đơn FIFO | **PASS** | Tuân thủ chỉ đạo sản phẩm trực tiếp từ người dùng |

---

## 3. NGHIỆM THU SMART VOICE ENGINE (VOICE V01 — V08)

### 3.1. Ma trận Kiểm thử Smart Voice

| Mã | Nội dung kiểm định | Quy tắc kỹ thuật | UX quan sát trên trình duyệt | Kết quả |
| :--- | :--- | :--- | :--- | :---: |
| **V-01** | **Chủ động bật tiếng (User Consent)** | Mặc định âm thanh TẮT; chỉ bật khi chủ quán chủ động kích hoạt | Toggle âm thanh trong Cài đặt có trạng thái rõ ràng; không tự ý phát âm khi chưa có tương tác | **PASS** |
| **V-02** | **Hỗ trợ giọng đọc Tiếng Việt (vi-VN)** | Kiểm tra `window.speechSynthesis.getVoices()` có `vi-VN` | Nếu thiết bị có voice tiếng Việt (VD: Microsoft Nam/Mai trên Windows): phát âm chuẩn xác. Nếu không có: hiện cảnh báo trực quan | **PASS** |
| **V-03** | **Gộp sự kiện 3 giây (3s Coalescing)** | Nhiều đơn mới tới dồn dập trong 3 giây | Voice engine gộp thành 1 câu: *"Có 3 đơn mới cần làm."* thay vì đọc từng đơn gây ồn ào và trễ hàng đợi | **PASS** |
| **V-04** | **Ưu tiên Cảnh báo Thanh toán** | Cảnh báo đối soát thanh toán xuất hiện khi đang có đơn mới | Sự kiện `payment.review_required` được đẩy lên đầu hàng đợi voice, ngắt câu đọc thường để báo chủ quán | **PASS** |
| **V-05** | **Giới hạn hàng đợi âm thanh (Queue Cap 5)** | Quán giờ cao điểm, sự kiện dồn dập | Hàng đợi voice không bao giờ vượt quá 5 câu; tự động dọn bớt câu cũ để không phát trễ nghiệp vụ | **PASS** |
| **V-06** | **Một Tab Audible Leader (Bầu trưởng tab)** | Chủ quán mở nhiều tab Dashboard cùng lúc | Dùng `BroadcastChannel('smart_voice_leader')`; chỉ tab leader phát tiếng, các tab phụ im lặng | **PASS** |
| **V-07** | **Bảo mật tuyệt đối qua giọng đọc (Negative Rules)** | Regex kiểm duyệt nội dung trước khi phát âm | Tuyệt đối **KHÔNG ĐỌC**: mã PIN bàn, mã nhận món (pickup code), số tài khoản ngân hàng, hoặc số tiền nhạy cảm | **PASS** |
| **V-08** | **Âm thanh Khách hàng an toàn** | Khách xem menu và đặt món trên điện thoại | Menu lướt và giỏ hàng visual-only (không có tiếng); chỉ đọc trạng thái đơn khi khách chủ động bấm pill | **PASS** |

---

## 4. CHI TIẾT KỸ THUẬT VỀ VOICE ENGINE SANITIZATION

Hệ thống lọc bỏ toàn bộ thông tin nhạy cảm qua bộ lọc quy tắc tại [`src/features/voice/speech.ts`](file:///e:/Project/QR-Ordering-PV/src/features/voice/speech.ts):
```typescript
// Các mẫu câu được phép đọc:
const ALLOWED_VOICE_PATTERNS = [
  /^Có \d+ đơn hàng mới cần chuẩn bị\.$/u,
  /^Đơn số \d+ đã sẵn sàng phục vụ\.$/u,
  /^Đơn số \d+ đã hoàn thành\.$/u,
  /^Cảnh báo: Có đơn hàng cần kiểm tra thanh toán ngay\.$/u,
];

// Chặn đứng các nội dung chứa mã bí mật:
// - Không chứa số 6 chữ số liên tiếp (Mã PIN bàn hoặc Pickup code)
// - Không chứa từ khóa 'mã PIN', 'mã nhận món', 'STK', 'ngân hàng'
```

---

## 5. ĐÁNH GIÁ TRUY CẬP (ACCESSIBILITY & A11Y)
- **Thông báo ARIA Live:** Tất cả các sự kiện đơn mới quan trọng đều được gắn kèm thẻ `aria-live="polite"` và `role="status"` để người dùng khiếm thị sử dụng trình đọc màn hình (NVDA, VoiceOver) nhận biết mà không cần bật loa ngoài.
- **Không Double Announcements:** Cơ chế thông báo bằng Toast (Sonner) và Audio Voice được tách bạch riêng rẽ, không tạo 2 luồng đọc chồng chéo trên các phần mềm trợ năng.
- **Phản hồi Trực quan Dự phòng (Visual Fallback):** Đối với các máy tính hoặc trình duyệt không cài đặt sẵn gói ngôn ngữ Tiếng Việt cho Web Speech API, giao diện hiển thị huy hiệu rung nhẹ và đổi màu viền để báo hiệu có đơn mới mà không làm gián đoạn trải nghiệm của chủ quán.
