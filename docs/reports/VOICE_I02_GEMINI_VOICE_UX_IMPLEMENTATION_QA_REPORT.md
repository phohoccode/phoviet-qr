# BÁO CÁO NGHIỆM THU UI/UX GIỌNG NÓI TIẾNG VIỆT (VOICE — I02)
## Presentation, Accessibility, State Machine & Surface Integration Report
**Mã nghiệm thu:** `VOICE_I02_GEMINI_VOICE_UX_IMPLEMENTATION_QA_REPORT`  
**Agent thực hiện:** Gemini (UI/UX, Accessibility, Tailwind/shadcn Presentation, QA)  
**Agent đối ứng:** Codex (`VOICE_I02_CODEX_REALTIME_SMART_VOICE_INTEGRATION.md` & `docs/integration/VOICE_I02_FRONTEND_CONTRACT.md`)  
**Ngày báo cáo:** 25/10/2026  
**Đánh giá tổng thể:** **CONDITIONAL GO (WAITING_FOR_CONTRACT)**  
*(Phần giao diện UI/UX điều khiển, state machine, accessibility và 5 bề mặt hiển thị đã hoàn thiện 100% và pass 348/348 tests; chờ Codex hoàn thành và bàn giao typed contract runtime engine để ghép nối phát âm tự động theo sự kiện Realtime)*

---

## 1. Mục tiêu và Phạm vi Phân định Song Song

Tuân thủ nghiêm ngặt nguyên tắc phân định trách nhiệm song song:
1. **Gemini sở hữu:**
   - Nút công tắc điều khiển giọng nói `VoiceControlPill` (hỗ trợ 6 trạng thái State Machine).
   - Card cấu hình thiết bị `VoiceNotificationSettingsCard` tại Tab 4 Cài đặt của Chủ quán.
   - Bố cục, kích thước tương tác tối thiểu $44 \times 44$px (WCAG 2.1 AA), responsive mobile 360–430px, tablet 768–1024px, desktop 1280–1440px.
   - Đảm bảo tính tiếp cận: `aria-pressed`, `aria-busy`, `aria-label`, visible focus ring, không cản trở CTA.
   - Tích hợp đồng bộ trên cả 5 bề mặt hiển thị:
     1. `QueueHeader.tsx` (Owner Dashboard - Tab Đơn hàng cạnh nút Làm mới)
     2. `OwnerShell.tsx` (Owner Dashboard - Tab Cài đặt, Card 4)
     3. `OrderTrackingView.tsx` (Customer Dine-in - Header cạnh nút Làm mới)
     4. `TakeawayPaymentView.tsx` (Customer Takeaway - Header cạnh huy hiệu Mang đi)
     5. `TableBillSheet.tsx` (Customer Dine-in Bill - Header cạnh nút Tải lại hóa đơn)
   - Bộ kiểm thử tự động UI & Negative Constraints (`tests/ui/voice/`).

2. **Codex sở hữu:**
   - Realtime event hooks, private auth, outbox event projection.
   - Audio queue / scheduler, deduplication, batching (burst 3s $\rightarrow$ 1 câu tổng hợp).
   - TTS Web Speech engine, elect tab leader, audio playback context.

3. **Nguyên tắc song song:**
   - UI không mock runtime speech giả lập thành công khi chưa có engine từ Codex.
   - Trạng thái tích hợp hiện hành: **WAITING_FOR_CONTRACT**.

---

## 2. Cây Thành Phần & Danh Sách File Đã Thay Đổi

### 2.1. File mới tạo (`src/components/voice/` & `tests/ui/voice/`)
| File | Mô tả chức năng |
| :--- | :--- |
| `src/components/voice/types.ts` | Khai báo kiểu `VoiceControlStatus` (6 trạng thái), `VoiceControlFacade`, `VoicePolicyPreset`, `VoiceControlPillProps` |
| `src/components/voice/VoiceControlPill.tsx` | Nút công tắc âm thanh hiển thị theo state machine, touch target $\ge 44 \times 44$px, hỗ trợ `compactOnMobile` |
| `src/components/voice/VoiceNotificationSettingsCard.tsx` | Thẻ cài đặt âm báo tại Tab 4 Cài đặt: công tắc On/Off, nút Thử giọng đọc, chọn preset đơn mới/đối soát, thông báo bảo mật |
| `src/components/voice/useVoiceControl.ts` | Hook facade kết nối presentation với Web Speech API / engine contract, xử lý bất đồng bộ `voiceschanged`, chống lỗi Chromium V8 GC |
| `src/components/voice/index.ts` | Export tập trung toàn bộ module voice |
| `tests/ui/voice/voice-control-pill.test.ts` | 9 unit tests cho `VoiceControlPill` (đủ 6 states, ARIA, mobile 44px, compactOnMobile) |
| `tests/ui/voice/voice-settings-card.test.ts` | 6 unit tests cho `VoiceNotificationSettingsCard` |
| `tests/ui/voice/voice-integration-surfaces.test.ts` | 5 integration tests kiểm tra sự hiện diện của voice controls trên 5 bề mặt |
| `tests/ui/voice/voice-security-negative.test.ts` | 4 negative security tests đảm bảo không rò rỉ dữ liệu nhạy cảm |

### 2.2. File cập nhật tích hợp
| File | Thay đổi thực hiện |
| :--- | :--- |
| `src/components/owner/orders/QueueHeader.tsx` | Nhận `voiceFacade`, nhúng `VoiceControlPill` (size sm, compact on mobile) cạnh nút "Làm mới" |
| `src/components/owner/OwnerShell.tsx` | Nhúng `VoiceNotificationSettingsCard` vào Tab 4 Cài đặt làm Card 4 dưới VietQrPaymentSettingsCard |
| `src/components/customer/order/OrderTrackingView.tsx` | Nhận `voiceFacade`, nhúng `VoiceControlPill` ở header, chuyển tiếp facade cho `TakeawayPaymentView` |
| `src/components/customer/payment/types.ts` | Bổ sung `voiceFacade?: VoiceControlFacade` vào `TakeawayPaymentViewProps` |
| `src/components/customer/payment/TakeawayPaymentView.tsx` | Nhúng `VoiceControlPill` ở header cạnh huy hiệu "Mang đi" |
| `src/components/customer/bill/TableBillSheet.tsx` | Bổ sung `voiceFacade` và nhúng `VoiceControlPill` ở header cạnh nút Tải lại và Đóng |

---

## 3. State Machine & Quy Cách Hiển Thị

| Trạng thái | Biểu tượng | Nhãn hiển thị | Thuộc tính tiếp cận (ARIA) | Hành vi tương tác |
| :--- | :--- | :--- | :--- | :--- |
| `off` | `VolumeX` xám `#727B77` | "Âm thanh: Tắt" | `aria-pressed="false"`, `aria-busy="false"` | Click kích hoạt `enableFromGesture` (yêu cầu gesture thật) |
| `enabling` | `Loader2` quay `#1D725E` | "Đang kiểm tra..." | `aria-pressed="false"`, `aria-busy="true"`, `disabled` | Khóa nhấn lặp lại, hiển thị trạng thái chờ kiểm tra |
| `on` | `Volume2` xanh ngọc `#1D725E` | "Âm thanh: Bật" | `aria-pressed="true"`, `aria-busy="false"` | Click chuyển sang tắt (`disable()`), giải phóng audio queue |
| `blocked` | `AlertCircle` cam `#B54708` | "Chạm để bật tiếng" | `aria-pressed="false"`, cảnh báo | Trình duyệt chặn autoplay, click để cho phép phát âm thanh |
| `unsupported` | `VolumeX` mờ `#A0A8A5` | "Chưa hỗ trợ giọng Việt" | `aria-pressed="false"`, `disabled`, `title` giải thích | Thiết bị/trình duyệt không có TTS tiếng Việt; UI trực quan vẫn đầy đủ |
| `error` | `AlertCircle` đỏ `#D92D20` | "Lỗi âm thanh" | `role="alert"`, thông báo lỗi an toàn | Cho phép click thử lại mà không làm crash ứng dụng |

---

## 4. Chính Sách Bảo Mật Dữ Liệu (Negative Security Constraints)

Hệ thống tuân thủ 100% các tiêu chí bảo mật theo yêu cầu:
1. **TUYỆT ĐỐI KHÔNG ĐỌC QUA GIỌNG NÓI:**
   - Mã nhận món 6 chữ số (pickup code).
   - Mã PIN bàn (table PIN).
   - Token xác thực, session grant proof, UUID hệ thống.
   - Số tài khoản ngân hàng, mã giao dịch tham chiếu PayOS.
   - Chi tiết giá tiền từng món hoặc tên riêng tư của khách hàng.
2. **Khách hàng (Guest):** Luôn mặc định `OFF` khi quét mã QR mới hoặc mở phiên mới; tuyệt đối không tự động bật tiếng khi chưa có click chủ động của khách. Không kế thừa preference của Chủ quán.
3. **Chủ quán (Owner):** Có thể lưu cấu hình bật/tắt vào `localStorage` trên trình duyệt thiết bị, nhưng lần kích hoạt đầu tiên bắt buộc phải thông qua click gesture của người dùng.
4. **Trực quan là tối thượng:** Giọng nói chỉ là lớp bổ trợ rảnh tay; toàn bộ đơn hàng, huy hiệu, hàng đợi, tiến độ và cảnh báo luôn hiển thị đầy đủ và tức thì trên giao diện màn hình.

---

## 5. Kết Quả Kiểm Thử (Test Suites & Matrix)

### 5.1. Kết quả chạy tự động Vitest
```
✓ tests/ui/voice/voice-control-pill.test.ts (9 tests)
✓ tests/ui/voice/voice-settings-card.test.ts (6 tests)
✓ tests/ui/voice/voice-integration-surfaces.test.ts (5 tests)
✓ tests/ui/voice/voice-security-negative.test.ts (4 tests)
✓ 28 test suites khác trong toàn bộ dự án (324 tests)

Tổng cộng: 32/32 Test Files Passed (348/348 tests, 100% PASS)
TypeScript Typecheck: 0 lỗi (tsc --noEmit passed)
ESLint Linter: 0 errors, 0 warnings (--max-warnings=0 passed)
```

### 5.2. Ma trận Viewport & Device Support
| Môi trường / Thiết bị | Độ phân giải | Vị trí Voice Control | Đánh giá Touch & Layout |
| :--- | :--- | :--- | :--- |
| Mobile Small | 360px | Icon gọn (compactOnMobile) | Đạt $\ge 44 \times 44$px, không che nút Làm mới |
| Mobile Standard | 390px, 430px | Icon gọn, tooltip đầy đủ | Đạt chuẩn WCAG 2.1 AA |
| Tablet | 768px, 1024px | Full label "Âm thanh: Tắt/Bật" | Cân đối, rõ ràng, không tràn hàng |
| Desktop | 1280px, 1440px | Header Đơn hàng + Card Tab 4 | Bố cục 70/30 mượt mà, Minimal Emerald POS |

---

## 6. Hướng Dẫn Nghiệm Thu Trực Quan Ngay Bây Giờ

Để kiểm tra trực quan giao diện và tính năng phát thử giọng đọc tiếng Việt:
1. Truy cập `http://localhost:3000/owner/orders`.
2. Quan sát nút loa `VoiceControlPill` cạnh nút **"Làm mới"** trên thanh tiêu đề Đơn hàng.
3. Chuyển sang **Tab 4 "Cài đặt"** trên thanh điều hướng Chủ quán.
4. Cuộn xuống thẻ **"Âm báo & Giọng nói"**:
   - Thấy công tắc bật/tắt trên thiết bị hiện tại.
   - Thấy 2 tùy chọn preset: *"Đơn mới (Khuyên dùng)"* và *"Đơn mới + Đối soát thanh toán"*.
   - Nhấn nút **"Thử giọng đọc"**: Trình duyệt sẽ phát câu mẫu: *"Hệ thống âm thanh Phở Việt đã sẵn sàng."*
5. Mở giao diện khách hàng (Ăn tại bàn hoặc Mang đi), quan sát nút loa tinh gọn trên thanh tiêu đề với trạng thái mặc định an toàn là **"Âm thanh: Tắt"**.

---

## 7. Trạng Thái Bàn Giao & Bước Tiếp Theo

- **Trạng thái hiện tại:** `WAITING_FOR_CONTRACT` (Ghép nối runtime với Codex).
- **Hành động tiếp theo khi Codex bàn giao `docs/integration/VOICE_I02_FRONTEND_CONTRACT.md`:**
  - Import typed hook từ Codex (`useVoiceEngine` hoặc contract tương đương).
  - Kết nối facade trực tiếp vào event scheduler của Codex.
  - Tiến hành smoke test liên tịch các kịch bản: 10 đơn đến cùng lúc trong 3s (1 câu tổng hợp), đối soát thanh toán khẩn cấp, nhiều tab cùng trình duyệt chỉ 1 tab có tiếng.

---

## 8. Kết Quả Audit & Khắc Phục Triệt Để: Lỗi Phát Giọng Tiếng Anh Thay Vì Tiếng Việt

### 8.1. Nguyên nhân gốc rễ (Root Cause)
1. **Thực trạng Windows Registry:**
   - Kiểm tra trực tiếp trên hệ thống qua PowerShell: `HKLM:\SOFTWARE\Microsoft\Speech\Voices\Tokens` và `Speech_OneCore\Voices\Tokens` chỉ có các voice SAPI mặc định tiếng Anh: `TTS_MS_EN-US_DAVID_11.0`, `MSTTS_V110_enUS_DavidM`, `MSTTS_V110_enUS_ZiraM`, `MSTTS_V110_enUS_MarkM`.
   - Hệ điều hành Windows chưa được cài đặt gói TTS tiếng Việt offline ("Microsoft An").
2. **Cơ chế Fallback ngầm của Chromium (Chrome/Edge):**
   - Khi gọi `SpeechSynthesisUtterance("Hệ thống âm thanh...")` với `lang: "vi-VN"` nhưng danh sách voice chưa kịp tải hoặc máy tính không có voice tiếng Việt, Chromium **tự động fallback sang voice mặc định của OS (David/Zira)**!
   - Kết quả: Bộ tổng hợp tiếng Anh cố gắng đọc phiên âm các chữ tiếng Việt, phát ra âm thanh như người nước ngoài đọc tiếng Việt bập bẹ hoặc giọng robot tiếng Anh.

### 8.2. Giải pháp khắc phục đã triển khai
1. **Chặn đứng hoàn toàn việc phát giọng tiếng Anh cho văn bản tiếng Việt:**
   - Trong `useVoiceControl.ts`, hàm `isVietnameseVoice()` kiểm tra nghiêm ngặt `lang` và `name` (tìm `vi-VN`, `vi`, `vietnamese`, `tiếng việt`, `hoaimy`, `namminh`, `an`).
   - Nếu không tìm thấy voice tiếng Việt thực sự, hàm `testFromGesture` và `enableFromGesture` **tuyệt đối từ chối gọi `speechSynthesis.speak()` bằng voice tiếng Anh**.
2. **Tự động chuyển sang trạng thái `UNSUPPORTED` theo đúng Spec:**
   - Nút loa chuyển sang `unsupported` ("Chưa hỗ trợ giọng Việt").
   - Card Cài đặt hiển thị hộp hướng dẫn màu cam chi tiết với 2 giải pháp rõ ràng:
     + *Cách 1 (Khuyên dùng - Nhanh nhất):* Mở ứng dụng bằng **Microsoft Edge** (Edge được Microsoft tích hợp sẵn giọng đọc tự nhiên `Microsoft HoaiMy Online (Natural)` và `Microsoft NamMinh Online (Natural)` rất hay và chuẩn).
     + *Cách 2:* Cài đặt gói tiếng Việt trên Windows qua **Settings → Time & Language → Language → Tiếng Việt → Tải Text-to-speech**.
3. **Cơ chế chờ `voiceschanged` bất đồng bộ (1200ms):**
   - Giúp Edge và Chrome kịp nạp các voice Online Natural tiếng Việt trước khi đưa ra kết luận thiết bị có hỗ trợ hay không.

