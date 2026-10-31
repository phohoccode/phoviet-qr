# BÁO CÁO TRIỂN KHAI GIAO DIỆN PHÂN TRANG ĐƠN HÀNG — P02 (GEMINI UI)

**Dự án:** Phở Việt QR Ordering  
**Sprint / Gói tính năng:** P02 — Owner Orders Pagination, Infinite Scroll, Accurate Counts & Refresh Preservation  
**Vai trò:** Gemini (Chuyên trách UI, Interaction, Bounded Scroll, IntersectionObserver, Visual States & UI Tests)  
**Phối hợp:** Codex (Chuyên trách Backend DB/RPC, API Route, `use-owner-orders-query.ts` Data Fetch & Realtime Reconcile)  
**Tài liệu Handoff tham chiếu:** `docs/handoffs/OWNER_ORDERS_P02_API_CONTRACT.md` (Codex Locked Contract)  
**Thời gian hoàn thành:** 31/10/2026  

---

## 1. Mục tiêu và Phạm vi thực hiện

Thực hiện tối ưu hóa giao diện danh sách đơn hàng của Chủ quán (Owner Orders View) trên cả 3 tab **Hàng đợi** (`queue`), **Lịch sử** (`history`), và **Thanh toán** (`exceptions`), đảm bảo:
1. **Tự động tải thêm (Automatic Infinite Scroll)** khi người dùng cuộn gần tới cuối danh sách, đồng thời giữ nguyên **nút bấm thủ công "Tải thêm"** làm fallback tin cậy cho accessibility và môi trường không hỗ trợ observer.
2. **Số lượng hiển thị trung thực (Accurate Counts)**:
   - Hiển thị thông số dạng điềm tĩnh: `Đang hiển thị X / Y đơn` (với `X` là số đơn thực tế đang render, `Y` là tổng số đơn trong DB khớp bộ lọc hiện tại).
   - Tuyệt đối không gán `orders.length` làm tổng số đơn trong chip `Tất cả (Y)`. Nếu backend chưa xác nhận số tổng, hiển thị nhãn `Tất cả` thuần túy.
3. **Bảo toàn vị trí cuộn & hiển thị thời gian thực (Refresh Preservation)**:
   - Khi có đơn mới tới từ realtime trong lúc chủ quán đang cuộn xem các trang cũ, danh sách giữ nguyên vị trí cuộn và hiển thị badge/banner thông báo `Có đơn mới · Cuộn lên đầu`.
   - Danh sách đơn hàng không bị giật nảy về đầu trang hoặc bị reset về 50 đơn khi revalidate.
4. **Nhãn ngữ nghĩa chính xác theo chuẩn FIFO**:
   - Tab **Hàng đợi**: hiển thị `Tải thêm đơn tiếp theo` (vì đơn tiếp theo trong hàng đợi là đơn kế tiếp theo thứ tự FIFO chế biến, không phải "cũ hơn").
   - Tab **Lịch sử** & **Thanh toán**: hiển thị `Tải thêm đơn cũ hơn`.

---

## 2. Các thành phần và tệp mã nguồn triển khai

| Tệp mã nguồn | Vai trò | Chi tiết thay đổi |
| :--- | :--- | :--- |
| [`orders-pagination-types.ts`](file:///e:/Project/QR-Ordering-PV/src/components/owner/orders/orders-pagination-types.ts) | Contract Adapter | Định nghĩa typed adapter `resolvePaginationCounts` kết nối dữ liệu Codex và UI Gemini; xử lý logic đếm chính xác, chống giả lập số tổng. |
| [`use-orders-infinite-scroll.ts`](file:///e:/Project/QR-Ordering-PV/src/components/owner/orders/use-orders-infinite-scroll.ts) | UI Hook | Hook `IntersectionObserver` gắn trực tiếp vào `scrollContainer` nội bộ (`root: containerRef.current`, `rootMargin: '200px 0px'`). Tự động ngắt kết nối khi unmount, chống lặp request. |
| [`OrdersPaginationFooter.tsx`](file:///e:/Project/QR-Ordering-PV/src/components/owner/orders/OrdersPaginationFooter.tsx) | UI Component | Chân danh sách phân trang: chứa thẻ `sentinel` ẩn, thanh loading spinner khi đang tải thêm, nút bấm fallback có aria-label đầy đủ, thông báo hết danh sách `Đã hiển thị toàn bộ Y đơn hàng`, và nút `Thử lại` khi gặp lỗi mạng. |
| [`OrderFilters.tsx`](file:///e:/Project/QR-Ordering-PV/src/components/owner/orders/OrderFilters.tsx) | UI Component | Nâng cấp chip `Tất cả`: chỉ hiện số lượng khi có `totalOrders` hợp lệ từ backend, loại bỏ hoàn toàn tình trạng hiển thị `Tất cả (50)` sai lệch khi DB có 128 đơn. |
| [`OwnerOrdersView.tsx`](file:///e:/Project/QR-Ordering-PV/src/components/owner/orders/OwnerOrdersView.tsx) | UI View chính | Tích hợp `listContainerRef` làm root bounded scroll container; gắn thanh tóm tắt số lượng `Đang hiển thị X / Y đơn`; tích hợp banner `Có đơn mới · Cuộn lên đầu`; tích hợp `OrdersPaginationFooter`. |

---

## 3. Quyết định kỹ thuật: Bounded Scroll Container & Observer Root

### Vấn đề kiến trúc
Dashboard Chủ quán có bố cục chia 2 cột trên Desktop (70/30) và 1 cột trên Mobile:
- Cột trái chứa danh sách đơn có thanh cuộn riêng biệt `overflow-y-auto` với chiều cao giới hạn (`max-h-[calc(100dvh-280px)]` trên mobile và `h-full` trên desktop).
- Nếu khởi tạo `IntersectionObserver` với `root: null` (mặc định gán vào viewport của window), observer sẽ không kích hoạt chính xác khi phần tử container nội bộ cuộn, dẫn đến lỗi không tự động tải thêm hoặc kích hoạt sai thời điểm.

### Giải pháp của Gemini
1. Gắn `listContainerRef = useRef<HTMLDivElement>(null)` vào chính thẻ container `overflow-y-auto custom-scrollbar`.
2. Truyền `containerRef: listContainerRef` vào `useOrdersInfiniteScroll`. Observer sử dụng `root: listContainerRef.current` và `rootMargin: '200px 0px'`, đảm bảo:
   - Kích hoạt tải trước 200px trước khi chủ quán cuộn tới đáy danh sách.
   - Hoạt động mượt mà độc lập trên cả màn hình di động 360–430px lẫn màn hình Desktop 1280px+.
   - Khi môi trường kiểm thử hoặc trình duyệt cũ không có `IntersectionObserver`, hook tự động fallback về `isObserverSupported = false` và nút bấm thủ công "Tải thêm" luôn sẵn sàng phục vụ.

---

## 4. Bảo toàn vị trí cuộn & Thông báo thời gian thực (Realtime UX)

1. **Khóa vị trí cuộn (Scroll Position Lock)**:
   - Danh sách render sử dụng `key={order.id}` duy nhất và ổn định. Khi các trang mới được nối vào cuối danh sách (`[...prev, ...newOrders]`), `scrollTop` của container không bị ảnh hưởng.
2. **Banner Đơn mới (New Order Banner)**:
   - Khi chủ quán đang cuộn sâu xuống dưới (`scrollTop > 120px`) để kiểm tra các đơn cũ, nếu có đơn mới xuất hiện ở đầu hàng đợi, giao diện không tự động nhảy giật màn hình lên đầu gây mất tập trung.
   - Hiển thị một banner nổi thanh lịch, cố định nhẹ ở đầu danh sách:
     ```tsx
     <div className="sticky top-2 z-10 flex justify-center animate-dialog-card-in">
       <button onClick={handleScrollToTop} className="py-1.5 px-3.5 rounded-full bg-[#1D725E] ...">
         <Bell className="w-3.5 h-3.5" />
         <span>Có đơn mới · Cuộn lên đầu</span>
       </button>
     </div>
     ```
   - Bấm vào banner sẽ cuộn êm (`smooth`) về đầu danh sách và đóng banner.

---

## 5. Khả năng tiếp cận & Phù hợp Design System (Accessibility & Tokens)

- **Màu sắc thương hiệu**: Sử dụng triệt để các biến thiết kế chuẩn Minimal Emerald: `#1D725E` (emerald đậm CTA), `#35977D` (emerald sáng viền/accent), `#E8F4F0` (nền xanh nhạt), `#F7F8F7` / `#FAFBFB` (nền surface), `#1D2522` (chữ tiêu đề), `#727B77` (chữ phụ).
- **Hỗ trợ bàn phím (Keyboard navigation)**: Nút tải thêm thủ công và nút thử lại có tabindex, hỗ trợ phím Space / Enter, có hiệu ứng `focus-visible:ring-2 focus-visible:ring-[#1D725E]`.
- **Hỗ trợ đầu đọc màn hình (Screen Readers)**:
  - Thẻ footer loading có `role="status" aria-live="polite"`.
  - Hộp cảnh báo lỗi có `role="alert"`.
  - Sentinel có `aria-hidden="true"` để không gây rối cho thiết bị trợ năng.
- **Tôn trọng Reduced Motion**: Không sử dụng các hiệu ứng chuyển động mạnh gây nhảy giật layout.
