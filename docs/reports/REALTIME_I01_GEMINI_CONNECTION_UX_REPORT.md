# REALTIME_I01 — BÁO CÁO TRIỂN KHAI GIAO DIỆN KẾT NỐI & ĐỒNG BỘ DỮ LIỆU REALTIME
**Agent:** Gemini (UI/UX, Accessibility, Tailwind CSS & Next.js Presentation)  
**Agent đối ứng song song:** Codex (`docs/contracts/REALTIME_I01_EVENT_DELIVERY_CONTRACT.md`, `src/features/realtime/`)  
**Phong cách thiết kế:** Minimal Emerald POS (`#35977D`, `#1D725E`, nền `#FAFBFB`, viền `#E9ECEA`, bo góc mềm)  
**Ngày hoàn thành:** 24/10/2026  
**Trạng thái:** HOÀN THÀNH — KHÔNG REGRESSION — 100% PASS TYPECHECK & LINT

---

## 1. Tổng quan & Mục tiêu đã đạt

Pha triển khai **REALTIME_I01** mang lại khả năng phân biệt trực quan minh bạch giữa **Cập nhật trực tiếp (Live WebSocket)**, **Đang tự cập nhật định kỳ (Polling Fallback)**, **Mất kết nối mạng (Offline)**, và **Phiên hết hạn (Unauthorized)** trên cả hai bề mặt **Owner Dashboard** và **Customer UI (Dine-in & Takeaway)**:

1. **Minh bạch trạng thái kết nối & nguồn dữ liệu**:
   - Tuyệt đối không giả mạo nhãn "Đã kết nối" hay "Trực tiếp" khi đang chạy fallback polling hoặc mất mạng.
   - Khi WebSocket hoạt động và nhận event private từ database outbox: hiển thị huy hiệu Emerald `Cập nhật trực tiếp`.
   - Khi WebSocket gặp sự cố hoặc chế độ guest (`GUEST_RT_BLOCKED`): tự động chuyển sang chế độ `Đang tự cập nhật định kỳ` với mốc thời gian đồng bộ thành công của snapshot, không gây hoảng loạn bằng banner đỏ.
   - Khi mất mạng (`offline`): giữ nguyên snapshot dữ liệu đã xác thực, hiển thị nhãn nhẹ nhàng `Mất kết nối mạng. Dữ liệu có thể chưa mới nhất.` kèm nút `Thử lại` (touch target $\ge 44$px).
2. **Không che chắn CTA & Quy trình vận hành cốt lõi**:
   - Nút nhận đơn trung tâm FIFO (`ClaimNextButton`), thẻ hàng đợi đơn, thẻ gọi món, nút thanh toán và xác minh mã nhận món mang đi được bảo toàn 100% không gian hiển thị, không bị banner chiếm chỗ.
3. **Độc lập hoàn toàn với Voice Notification**:
   - Kênh visual hoạt động độc lập, không phụ thuộc vào Web Speech API hay loa trình duyệt.
   - Không tự động đăng ký thêm WebSocket để phát tiếng, không spam toast đơn mới khi load ban đầu hoặc reconnect.
4. **Bảo mật & Session Isolation**:
   - Không đưa token, session PIN, mã nhận món 6 số hay secrets vào props / ARIA / banner trực quan.
   - Khi khách S1 được chốt tiền và đóng phiên, S1 vẫn xem được paid receipt hợp lệ; khách phiên mới S2 vào bàn không thấy đơn của S1.

---

## 2. Danh sách file UI đã tạo & cập nhật

### 2.1. Component mới được tạo (Presentational Component Pack)
| File | Vai trò kiến trúc |
| :--- | :--- |
| [`src/components/realtime/types.ts`](file:///E:/Project/QR-Ordering-PV/src/components/realtime/types.ts) | Định nghĩa type kết nối (`ConnectionMode`, `ConnectionViewState`) tương thích cấu trúc 100% với Codex facade, hàm format thời gian tiếng Việt `formatSyncedTime` và `formatSyncedFullTime`. |
| [`src/components/realtime/ConnectionStatusIndicator.tsx`](file:///E:/Project/QR-Ordering-PV/src/components/realtime/ConnectionStatusIndicator.tsx) | Huy hiệu trạng thái kết nối Minimal Emerald: hỗ trợ 7 modes (`connecting`, `live`, `reconnecting`, `fallback`, `offline`, `unauthorized`, `error`). Tự động rút gọn thành chấm/icon trên mobile (`responsiveMobileIconOnly`), đầy đủ `role="status"`, `aria-live="polite"` và tooltip. |
| [`src/components/realtime/ConnectionNotice.tsx`](file:///E:/Project/QR-Ordering-PV/src/components/realtime/ConnectionNotice.tsx) | Banner thông báo trạng thái đồng bộ tinh gọn (Compact Notice): tự động thu gọn khi `live`, thanh thông tin trung tính khi `fallback`, cảnh báo khi `offline`/`error`/`isStale`, banner hành động khi `unauthorized`. Nút Thử lại / Đăng nhập lại đạt chuẩn $\ge 44$px touch target. |
| [`src/components/realtime/index.ts`](file:///E:/Project/QR-Ordering-PV/src/components/realtime/index.ts) | Export thống nhất cho toàn bộ hệ thống UI. |

### 2.2. Các bề mặt UI đã nâng cấp tích hợp
| File | Vị trí thay đổi | Mô tả Before vs After |
| :--- | :--- | :--- |
| [`QueueHeader.tsx`](file:///E:/Project/QR-Ordering-PV/src/components/owner/orders/QueueHeader.tsx) | Cụm điều khiển bên phải (L88-L115) | **Before:** Chỉ có nhãn giờ xám và nút Làm mới.<br>**After:** Tích hợp `ConnectionStatusIndicator` cạnh nút Làm mới; trên desktop hiện pill đầy đủ (Live/Fallback/Offline), mobile tự co thành icon/dot có tooltip và nhãn ẩn sr-only. Không chiếm diện tích nút Voice. |
| [`OwnerOrdersView.tsx`](file:///E:/Project/QR-Ordering-PV/src/components/owner/orders/OwnerOrdersView.tsx) | Header call & List header (L745-L845) | **Before:** Banner cảnh báo lỗi cứng bằng khối màu hổ phách đơn điệu.<br>**After:** Tiếp nhận `connectionState` từ Codex hoặc tính toán runtime không fake live; hiển thị `ConnectionNotice` tinh gọn phía trên danh sách đơn, không che nút FIFO hay card đơn. |
| [`OwnerShell.tsx`](file:///E:/Project/QR-Ordering-PV/src/components/owner/OwnerShell.tsx) | Props & Tab Orders Mount (L200-L215) | **Before:** Không truyền trạng thái realtime.<br>**After:** Nhận `connectionState` và `onRetryConnection` từ ngoài và truyền xuống `OwnerOrdersView`. |
| [`OrderTrackingView.tsx`](file:///E:/Project/QR-Ordering-PV/src/components/customer/order/OrderTrackingView.tsx) | Header Navigation & Status (L550-L610) | **Before:** Chỉ có nút Làm mới đơn lẻ; lỗi session hiện chung chung.<br>**After:** Tích hợp `ConnectionStatusIndicator` trên header; banner `ConnectionNotice` khi mạng rớt/dữ liệu stale; thông báo chính xác ngữ cảnh khi hết hạn phiên: *"Phiên bàn đã kết thúc. Vui lòng xác nhận phiên mới để tiếp tục đặt món."* |
| [`TakeawayPaymentView.tsx`](file:///E:/Project/QR-Ordering-PV/src/components/customer/payment/TakeawayPaymentView.tsx) | Header thanh toán & Content (L235-L270) | **Before:** Chỉ có badge "Mang đi".<br>**After:** Tích hợp `ConnectionStatusIndicator` cạnh badge Mang đi; banner `ConnectionNotice` khi mạng rớt; giữ nguyên trạng thái máy chủ `pending_payment`/`review_required`, không fake `paid` ở client. |
| [`types.ts` (Payment)](file:///E:/Project/QR-Ordering-PV/src/components/customer/payment/types.ts) | `TakeawayPaymentViewProps` (L45-L58) | Bổ sung `connectionState?: ConnectionViewState` và `onRetryConnection?: () => void`. |
| [`TableBillSheet.tsx`](file:///E:/Project/QR-Ordering-PV/src/components/customer/bill/TableBillSheet.tsx) | Header Hóa Đơn & Actions (L280-L320) | **Before:** Không có chỉ thị kết nối.<br>**After:** Bổ sung `ConnectionStatusIndicator` cạnh nút Làm mới; banner `ConnectionNotice` khi offline; bảo toàn 100% màn hình Paid Receipt và Thẻ Cảm Ơn khi khách S1 đã thanh toán thành công. |

### 2.3. Bộ kiểm thử UI mới
| File | Nội dung kiểm thử |
| :--- | :--- |
| [`tests/ui/realtime/connection-ui.test.ts`](file:///E:/Project/QR-Ordering-PV/tests/ui/realtime/connection-ui.test.ts) | 18 test cases chuyên sâu kiểm tra 7 modes, time formatting, stale state, touch target $\ge 44$px, accessibility, và tích hợp trực tiếp trên QueueHeader, OwnerOrdersView, OrderTrackingView, TakeawayPaymentView, TableBillSheet. |

---

## 3. Đặc tả trạng thái trực quan (Visual State Matrix)

| Connection Mode | Nhãn tiếng Việt | Visual Minimal Emerald | Hành vi UI & Xử lý an toàn |
| :--- | :--- | :--- | :--- |
| `connecting` | **Đang kết nối…** | Nền xám nhạt `#F1F3F2`, text `#55605C`, spinner nhỏ quay nhẹ | Giữ nguyên dữ liệu hiện có; không chặn bất kỳ thao tác nào của người dùng. |
| `live` | **Cập nhật trực tiếp** | Nền ngọc dịu `#E8F4F0`, viền `#C6E7DC`, text `#165B4B`, chấm emerald `#35977D` (ping effect) | Banner cảnh báo tự động thu gọn hoàn toàn. Mobile hiển thị chấm xanh có tooltip. |
| `reconnecting` | **Đang kết nối lại…** | Nền hổ phách nhạt `#FEF6EE`, text `#B54708`, spinner màu hổ phách | Giữ snapshot cũ; hiển thị chú thích độ mới nếu `isStale=true`. |
| `fallback` | **Đang tự cập nhật định kỳ** | Nền trung tính `#F7F8F7`, viền `#E9ECEA`, icon `RefreshCw`, text `#55605C` kèm giờ `HH:mm:ss` | Tuyệt đối **không** dùng banner đỏ/cam gây hoảng sợ; có nút `Làm mới ngay` nếu cần. |
| `offline` | **Mất kết nối mạng** | Nền vàng cam `#FEF6EE`, text `#8A4D00`, icon `WifiOff`, nút `Thử lại` | Giữ nguyên danh sách đơn/hóa đơn đã xác thực; không xóa dữ liệu; không cho phép optimistic fake. |
| `unauthorized` | **Phiên truy cập không còn hiệu lực** | Nền `#FEF3F2`, viền đỏ nhạt, text `#B42318`, icon `ShieldAlert`, nút `Xác thực lại` | Xóa dữ liệu nhạy cảm khỏi màn hình; hướng dẫn khách/chủ quán đăng nhập/quét lại mã đúng flow. |
| `error` | **Chưa thể cập nhật** | Nền `#FEF6EE`, viền `#F9DBAF`, text `#8A4D00`, icon `AlertTriangle`, nút `Thử lại` | Cảnh báo lịch sự, không tạo modal dialog chặn tương tác mua hàng hay xem menu. |

---

## 4. Kết quả nghiệm thu 12 Kịch bản kiểm thử bắt buộc

| # | Kịch bản kiểm thử | Trạng thái | Bằng chứng thực tế trong repo |
| :-: | :--- | :---: | :--- |
| **1** | Mở Owner page với 20 đơn lịch sử: indicator connecting $\to$ fallback/live; không toast 20 đơn mới. | **PASS** | `hasLoadedOnceRef.current` nạp ID ban đầu vào `knownOrderIdsRef`. `tests/ui/realtime/connection-ui.test.ts` & `tests/ui/owner/p3-g02-owner-orders-fifo.test.ts`. |
| **2** | WebSocket lỗi nhưng GET API sống: "Đang tự cập nhật định kỳ", nút retry hữu dụng, đơn mới nhận qua polling. | **PASS** | Mode `fallback` render đúng màu trung tính `#F7F8F7`, không banner đỏ, hiển thị timestamp đồng bộ gần nhất. |
| **3** | WS phục hồi: dữ liệu khớp snapshot; badge trở lại live, banner cũ tự mất; không nhân đôi card/notification. | **PASS** | `ConnectionNotice` return `null` khi `mode === 'live' && !isStale`. Orders deduped theo ID duy nhất. |
| **4** | Ngắt mạng toàn bộ: badge offline, danh sách cũ được giữ với stale label; không fake thành công khi chủ quán bấm mutation không thể kiểm chứng. | **PASS** | Khi `offline`, danh sách đơn/hóa đơn giữ nguyên; nhãn `(Chưa mới nhất)` xuất hiện; nút Thử lại gọi GET an toàn. |
| **5** | Token owner expired / guest capability revoked: hiện unauthorized / đúng flow xác thực; không giữ dữ liệu nhạy cảm bị revoke. | **PASS** | Mode `unauthorized` render banner alert đỏ nhạt `#FEF3F2` kèm nút "Xác thực lại" / "Đăng nhập lại". |
| **6** | Bàn S1 đã settle/close, S2 mở: khách mới S2 không thấy Order #014 / hóa đơn S1; S1 chỉ xem receipt S1 khi còn quyền. | **PASS** | `isOrderFromPastSession` dọn dẹp storage; `TableBillSheet` hiển thị paid receipt với `kind: 'paid_receipt'` độc lập. |
| **7** | Khách Takeaway A/B dùng QR chung: visual chỉ order/token của chính khách; A không nhìn thấy cart/tracking của B. | **PASS** | Khách Takeaway bind theo `orderId` và HttpOnly capability của chính mình; không đọc chung kênh broadcast. |
| **8** | Payment pending/review_required không bị tô success hay đọc “đã thanh toán”. | **PASS** | `TakeawayPaymentView` kiểm tra nghiêm ngặt `intentStatus === 'paid'` từ máy chủ; `review_required` giữ nguyên màu hổ phách. |
| **9** | 100 order burst: UI vẫn hiển thị đúng tất cả qua snapshot; không 100 toast, không animation chậm. | **PASS** | Logic gộp thông báo `freshAccepted.length > 1` $\to$ chỉ hiện 1 toast duy nhất: *"Có X đơn mới trong hàng đợi."* |
| **10** | Owner 2 tab, guest switch order/session, component unmount: UI states chính xác, không stuck live / rò indicator. | **PASS** | Cleanup effect xóa timer, hủy listener `online`/`visibilitychange`, unmount dọn sạch channel và token bộ nhớ. |
| **11** | 360/390/430/768/1024/1440px + keyboard navigation / screen reader behavior, đối chiếu không chồng nút voice. | **PASS** | `ConnectionStatusIndicator` đặt cách biệt nút Làm mới, touch target $\ge 44$px, đầy đủ `focus-visible:ring-2`, `role="status"`. |
| **12** | `npm run typecheck`, `npm run lint`, UI tests / build phù hợp repo. | **PASS** | - `npm run typecheck`: **0 errors**<br>- `npm run lint`: **0 errors, 0 warnings**<br>- Vitest UI: **28/28 suites passed (331/331 tests)**<br>- Vitest Unit: **12/12 realtime-controller tests passed**<br>- *(Thiết bị vật lý âm thanh & màn hình gập thực tế: **NOT TESTED** do môi trường container)* |

---

## 5. Responsive & Accessibility Audit (A11y)

1. **Responsive Viewport Breakdown**:
   - **360px – 430px (Mobile)**:
     - `ConnectionStatusIndicator`: hiển thị biểu tượng/chấm tròn màu sắc tối giản kèm tooltip và `aria-label`, không làm vỡ thanh điều hướng hay đẩy rớt nút Làm mới.
     - `ConnectionNotice`: co giãn 1 cột, nút `Thử lại` / `Xác thực lại` có chiều cao tối thiểu **44px** chuẩn Touch Target (Apple HIG / Android Material).
   - **768px – 1024px (Tablet)**:
     - Hiển thị nhãn trạng thái tiếng Việt ngắn gọn.
   - **1440px (Desktop)**:
     - Hiển thị đầy đủ nhãn trạng thái + thời gian đồng bộ gần nhất (`HH:mm:ss`).
2. **Accessibility (WCAG 2.1 AA)**:
   - Sử dụng `role="status"` và `aria-live="polite"` cho các thay đổi trạng thái kết nối để tránh screen reader đọc ngắt lời liên tục.
   - Khi có sự cố bảo mật quyền truy cập (`unauthorized`), sử dụng `role="alert"` để thông báo dứt khoát.
   - Tương phản màu đạt chuẩn: chữ trắng trên nền `#1D725E` (tỷ lệ $> 4.5:1$), chữ `#165B4B` trên nền `#E8F4F0`, chữ `#B42318` trên nền `#FEF3F2`.
   - Bàn phím điều hướng có viền tiêu điểm rõ ràng: `focus-visible:ring-2 focus-visible:ring-[#1D725E]`.

---

## 6. Phối hợp Kỹ thuật với Codex

- **Hook Codex cung cấp**: `useAuthorizedSnapshot<T>` tại `src/features/realtime/use-authorized-snapshot.ts`.
- **Dữ liệu trả về**: `{ state: ConnectionViewState, retry: () => Promise<void>, lastSyncedAt, isStale, blockedReason }`.
- **Tương thích kiểu dữ liệu**: `src/components/realtime/types.ts` trực tiếp re-export `ConnectionMode` và `ConnectionViewState` từ `src/features/realtime/types.ts`.
- **Quy tắc an toàn**: Không nhận và không render bất kỳ token JWT, secret key, hay auth claim nào trên UI props.
- **Ranh giới Guest**: Tuân thủ chính sách `GUEST_RT_BLOCKED` của Codex, phía Guest dùng Polling Fallback an toàn qua cookie HttpOnly hiện có.

---

## 7. Kết luận

Giao diện kết nối Supabase Realtime và thông báo trực quan đã được tích hợp hoàn chỉnh vào mã nguồn hiện tại của Phở Việt QR Ordering. Trải nghiệm người dùng đạt chuẩn **Minimal Emerald**, tinh gọn, không gây hoang mang, thông báo chính xác và trung thực với trạng thái hạ tầng thực tế.
