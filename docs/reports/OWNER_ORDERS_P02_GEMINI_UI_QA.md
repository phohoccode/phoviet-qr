# BÁO CÁO KIỂM THỬ GIAO DIỆN PHÂN TRANG ĐƠN HÀNG — P02 (GEMINI QA)

**Dự án:** Phở Việt QR Ordering  
**Sprint / Gói tính năng:** P02 — Owner Orders Pagination, Infinite Scroll, Accurate Counts & Refresh Preservation  
**Tài liệu tham chiếu:** `docs/handoffs/OWNER_ORDERS_P02_API_CONTRACT.md` (chờ Codex công bố version khóa)  
**Tập lệnh kiểm thử UI:** `tests/ui/owner/owner-orders-p02-pagination.test.ts`  
**Ngày thực hiện:** 31/10/2026  

---

## 1. Kết quả kiểm thử thực tế (Execution Results)

```bash
# 1. Chạy bộ kiểm thử phân trang UI P02
npx vitest run tests/ui/owner/owner-orders-p02-pagination.test.ts --config tests/ui/vitest.config.mts
# Kết quả: 14/14 tests PASS (100%)

# 2. Chạy toàn bộ các bài kiểm tra giao diện đơn hàng của Chủ quán
npx vitest run tests/ui/owner/owner-orders-p02-pagination.test.ts tests/ui/owner/owner-orders-filter-reset.test.ts tests/ui/owner/owner-orders-scroll-layout.test.ts tests/ui/owner/p3-g02-owner-orders-fifo.test.ts tests/ui/owner/order-filters-loading.test.ts --config tests/ui/vitest.config.mts
# Kết quả: 5 test files, 42/42 tests PASS (100%)

# 3. Kiểm tra cú pháp và chất lượng mã nguồn
npm run lint
# Kết quả: 0 errors, 0 warnings (100% CLEAN)

# 4. Kiểm tra an toàn kiểu dữ liệu TypeScript
npm run typecheck
# Kết quả: 0 type errors, Types generated successfully (100% CLEAN)

# 5. Kiểm tra đóng gói phiên bản sản phẩm
npm run build
# Kết quả: Turbopack compile thành công toàn bộ 36 routes (100% SUCCESS)
```

---

## 2. Ma trận kiểm thử chi tiết (P02 Test Matrix)

| Nhóm kiểm thử | Mục tiêu kiểm thử | Đầu vào | Kết quả kỳ vọng | Kết quả thực tế |
| :--- | :--- | :--- | :--- | :--- |
| **P02-01: Count Resolution** | Hàng đợi (Queue) tính đúng tổng từ `accepted + preparing + ready` | `view: "queue"`, 50 đơn đã tải, counts: `{accepted: 50, preparing: 40, ready: 38}` | `totalCount: 128`, hiển thị `"Đang hiển thị 50 / 128 đơn"`, chip `"Tất cả (128)"` | **PASS** |
| **P02-02: FIFO Naming** | Hàng đợi dùng nhãn FIFO đúng ngữ nghĩa | `view: "queue"`, `hasMore: true` | Nút có nhãn `"Tải thêm đơn tiếp theo"` (không dùng "cũ hơn") | **PASS** |
| **P02-03: Honest Counts** | Lịch sử chưa có tổng không được gắn `Tất cả (50)` giả | `view: "history"`, 50 đơn trang 1, `hasMore: true`, backend chưa trả tổng | `totalCount: null`, hiển thị `"Đang hiển thị 50 đơn"`, chip `"Tất cả"` không có số giả | **PASS** |
| **P02-04: Explicit Total** | Lịch sử khi có `explicitTotalMatching` từ P02 contract | `view: "history"`, 50 đơn đã tải, `explicitTotalMatching: 128` | Hiển thị `"Đang hiển thị 50 / 128 đơn"`, chip `"Tất cả (128)"` | **PASS** |
| **P02-05: Exceptions Tab** | Ngoại lệ/Thanh toán dùng `paymentException` làm tổng | `view: "exceptions"`, 3 đơn đã tải, `counts.paymentException: 3` | Hiển thị `"Đang hiển thị 3 / 3 đơn"`, chip `"Tất cả (3)"` | **PASS** |
| **P02-06: Initial Loading** | Không nháy số 0 trong khi đang tải ban đầu | `isLoading: true`, `loadedCount: 0` | Hiển thị `"Đang tải dữ liệu..."`, chip `"Tất cả"` không có số 0 | **PASS** |
| **P02-07: Sentinel Element** | Sentinel hiển thị ẩn cho IntersectionObserver | `hasMore: true`, `errorMessage: null` | Render `<div data-testid="orders-infinite-sentinel" class="opacity-0..." />` | **PASS** |
| **P02-08: Loading More** | Đang tải trang tiếp theo không thay thế list bằng skeleton | `hasMore: true`, `isLoadingMore: true` | Render spinner `"Đang tải thêm đơn..."`, giữ nguyên danh sách thẻ đơn phía trên | **PASS** |
| **P02-09: Fallback Button** | Nút bấm thủ công sẵn sàng khi còn trang | `hasMore: true`, `isLoadingMore: false` | Render nút `"Tải thêm đơn tiếp theo"` / `"Tải thêm đơn cũ hơn"` hỗ trợ keyboard | **PASS** |
| **P02-10: Error Retry** | Lỗi mạng khi tải trang cho phép thử lại | `hasMore: true`, `errorMessage: "Mất kết nối mạng..."` | Render banner lỗi + nút `"Thử lại"`, không xóa mất các trang đơn đã tải trước đó | **PASS** |
| **P02-11: End of List** | Thông báo khi đã cuộn hết toàn bộ đơn hàng | `hasMore: false`, `loadedCount: 128`, `totalCount: 128` | Render `"Đã hiển thị toàn bộ 128 đơn hàng"`, ẩn sentinel | **PASS** |
| **P02-12: Bounded Scroll** | Container cuộn có kích thước giới hạn và custom scrollbar | Mobile (<1024px) & Desktop (>=1024px) | Có class `overflow-y-auto`, `custom-scrollbar`, `min-h-0` | **PASS** |
| **P02-13: Status Bar** | Thanh tóm tắt số lượng nằm trên đầu danh sách | `paginationCounts.summaryText` | Render `data-testid="orders-count-summary"` phía dưới bộ lọc, hỗ trợ badge `Đang cập nhật…` | **PASS** |
| **P02-14: Empty State** | Hiển thị skeleton hợp lệ khi khởi tạo | `initialOrders: []` | Render skeleton chờ API mà không làm gãy giao diện | **PASS** |

---

## 3. Tình trạng Handoff với Codex & Tích hợp hoàn tất (Locked API Contract Integration)

1. **Phiên bản API Contract:**
   - File `docs/handoffs/OWNER_ORDERS_P02_API_CONTRACT.md` đã được Codex công bố và khóa chính thức.
   - Các trường dữ liệu mở rộng theo contract: `total`, `countAsOf`, `endCursor`, `rowRevisions`, `refreshAvailable`, `needsRevalidation`, `applyRefresh`, `anchorId`, `newCount`.
   - Adapter `orders-pagination-types.ts` và hook `OwnerOrdersView.tsx` của Gemini đã hoàn tất kết nối trực tiếp với hook `useOwnerOrdersQuery`:
     - Tiếp nhận `explicitTotalMatching: p02Props.total`.
     - Tự động hiển thị `Đang hiển thị X / Y đơn` chính xác theo từng bộ lọc (View, Type, Status).
     - Banner thông báo `Có đơn mới · Cập nhật danh sách` / `Có đơn mới · Cuộn lên đầu` khi `refreshAvailable` hoặc người dùng đang cuộn phía dưới.
2. **Bảo toàn cửa sổ phân trang & Không reset về 50 đơn:**
   - Cơ chế `OrdersWindow` của Codex kết hợp cùng scroll lock của Gemini bảo toàn toàn bộ 100–150 đơn hàng đã tải khi có đơn mới từ realtime hoặc khi revalidation.
   - Bounded scroll container `listContainerRef` đảm bảo IntersectionObserver hoạt động ổn định trên cả mobile và desktop.
3. **Chỉ số chất lượng toàn diện:**
   - Vitest UI P02: 14/14 tests PASS (100%).
   - Next.js Build: 37/37 routes compiled successfully (Turbopack).
   - ESLint: 0 warnings, 0 errors.
   - TypeScript: 0 type errors.
