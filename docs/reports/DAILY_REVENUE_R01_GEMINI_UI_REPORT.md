# BÁO CÁO DOANH THU CUỐI NGÀY (DAILY REVENUE R01) — GEMINI UI & BROWSER QA REPORT

**Dự án:** Phở Việt QR Ordering  
**Vai trò:** Senior Frontend / UI Engineer (Gemini) — Owner Dashboard UI, Category Breakdown & Browser QA  
**Ngày thực hiện:** 26/10/2026 (Múi giờ vận hành: `Asia/Ho_Chi_Minh`)  
**Backend song song:** Codex Backend (`r01_owner_daily_revenue`, migrations `20261027000100` -> `20261027000700`)  
**Design Tokens:** Màu thương hiệu Phở Việt `#35977d`, emerald accents `#1d725e`, nền `#fbfdfc`, viền `#e9ecea`, typography Be Vietnam Pro / Sans-serif.

---

## 1. Mục tiêu Nghiệp vụ Hoàn thành

Vào cuối ngày dịp Tết, chủ quán mở điện thoại hoặc desktop xem ngay:
1. **Tổng thực thu trong ngày kinh doanh (VND)**: Hiển thị nổi bật theo giao dịch thanh toán thành công trong ngày theo múi giờ `Asia/Ho_Chi_Minh`, không phụ thuộc múi giờ thiết bị của chủ quán.
2. **Phân bổ theo danh mục món (Category Breakdown)**: Phở, đồ uống, món ăn thêm... thể hiện chi tiết: Số lượng bán, Doanh số trước điều chỉnh, Thực thu phân bổ, và Tỷ trọng (%) kèm thanh trực quan. Nhóm món không có danh mục được tự động hiển thị `"Chưa phân loại"`.
3. **Đóng góp theo kênh phục vụ**: So sánh trực quan giữa **Tại bàn (Dine-in)** và **Mang đi (Takeaway)** về doanh thu, số đơn hoàn tất và tỷ lệ phần trăm.
4. **Đối soát & Minh bạch dòng tiền**: Cảnh báo rõ ràng nếu có khoản điều chỉnh chưa phân bổ (`unallocatedAdjustments`), chênh lệch đối soát (`difference !== 0`), hoặc hệ thống chưa tích hợp hoàn tiền tự động (`refundSupport: false`). Tuyệt đối không giả định số liệu, không làm tròn gộp lẫn lộn.
5. **Hiệu năng & Trải nghiệm Tết**: Lazy-load toàn bộ module báo cáo khi chủ quán bấm vào tab "Báo cáo", đảm bảo màn hình nhận đơn hàng và bếp (FIFO) không bao giờ bị ảnh hưởng hay trigger fetch thừa.
6. **Xuất báo cáo CSV chuẩn Excel**: Tích hợp UTF-8 BOM (`\uFEFF`) để Excel đọc đúng tiếng Việt có dấu, đồng thời phòng chống triệt để tấn công CSV Formula Injection (`=`, `+`, `-`, `@`).

---

## 2. Danh mục Kiến trúc & Thành phần UI Đã Triển khai

Toàn bộ mã nguồn UI tuân thủ Next.js App Router, React 19, Tailwind CSS và shadcn/ui patterns:

| Thành phần | Đường dẫn | Chức năng & Quyết định thiết kế |
|---|---|---|
| **DailyRevenueReportView** | [DailyRevenueReportView.tsx](file:///e:/Project/QR-Ordering-PV/src/components/owner/reports/DailyRevenueReportView.tsx) | Màn hình chính: Quản lý state ngày kinh doanh, quick chips ("Hôm nay", "Hôm qua"), bộ lọc kênh ("Tất cả", "Tại bàn", "Mang đi"), nút Làm mới, Xuất CSV, xử lý các trạng thái Future Date, Empty Date, No Source API, và Error với Retry. |
| **DailyRevenueSummaryCards** | [DailyRevenueSummaryCards.tsx](file:///e:/Project/QR-Ordering-PV/src/components/owner/reports/DailyRevenueSummaryCards.tsx) | Grid 4 thẻ responsive: Tổng thực thu (nổi bật nền `#E8F4F0` viền `#A8DACD` số tiền lớn `#114B3E`), Doanh số món trước Đ/C, Đơn đã thanh toán, Số món đã bán. |
| **DailyRevenueCategoryTable** | [DailyRevenueCategoryTable.tsx](file:///e:/Project/QR-Ordering-PV/src/components/owner/reports/DailyRevenueCategoryTable.tsx) | Bảng phân bổ danh mục: Sắp xếp theo thực thu giảm dần, hỗ trợ sort cột, thanh tỷ trọng trực quan (Progress bar), fallback `"Chưa phân loại"`, chú thích mẫu số tính tỷ trọng tránh gây hiểu nhầm. |
| **DailyRevenueReconciliationBanner** | [DailyRevenueReconciliationBanner.tsx](file:///e:/Project/QR-Ordering-PV/src/components/owner/reports/DailyRevenueReconciliationBanner.tsx) | Banner cảnh báo đối soát chuẩn mực (`bg-[#FEF6EE] border-[#F9DBAF]`): Cảnh báo khi có chênh lệch dòng tiền, hiển thị khoản điều chỉnh chưa phân bổ, danh sách warnings từ backend, và ghi chú hoàn tiền. |
| **DailyRevenueChannelComparison** | [DailyRevenueChannelComparison.tsx](file:///e:/Project/QR-Ordering-PV/src/components/owner/reports/DailyRevenueChannelComparison.tsx) | Thẻ so sánh Tại bàn vs Mang đi với progress bar, số đơn hoàn tất, doanh số món và thực thu. |
| **DailyRevenuePaymentMethods** | [DailyRevenuePaymentMethods.tsx](file:///e:/Project/QR-Ordering-PV/src/components/owner/reports/DailyRevenuePaymentMethods.tsx) | Thống kê phương thức thanh toán đối soát (Tiền mặt, Chuyển khoản payOS) hiển thị khi API có dữ liệu. |
| **DailyRevenueSkeleton** | [DailyRevenueSkeleton.tsx](file:///e:/Project/QR-Ordering-PV/src/components/owner/reports/DailyRevenueSkeleton.tsx) | Skeleton loading layout-matching, ngăn hiện tượng nhảy giật giao diện (CLS = 0). |
| **date-utils** | [date-utils.ts](file:///e:/Project/QR-Ordering-PV/src/components/owner/reports/date-utils.ts) | Xử lý ngày giờ múi giờ Việt Nam (`Asia/Ho_Chi_Minh`), định dạng tiền tệ `formatVnd(1250000)` -> `1.250.000 ₫`, kiểm tra ngày tương lai. |
| **csv-export** | [csv-export.ts](file:///e:/Project/QR-Ordering-PV/src/components/owner/reports/csv-export.ts) | Tạo file CSV có UTF-8 BOM `\uFEFF`, escape formula injection (`'`, `"`), hỗ trợ tải file trực tiếp trên trình duyệt. |
| **daily-revenue-client** | [daily-revenue-client.ts](file:///e:/Project/QR-Ordering-PV/src/features/owner/daily-revenue-client.ts) | Adapter kết nối API chuẩn `GET /api/owner/reports/daily-revenue?date=YYYY-MM-DD&channel=...` sử dụng `menuRequest`. |
| **Contract Types** | [daily-revenue.ts](file:///e:/Project/QR-Ordering-PV/src/types/contracts/daily-revenue.ts) | Đồng bộ schema TypeScript với Codex: `DailyRevenueReportView`, `DailyRevenueReport`, `DailyRevenueTotals`, `DailyRevenueCategoryItem`, `DailyRevenueChannelItem`, v.v. |
| **Owner Navigation** | [OwnerHeaderPills.tsx](file:///e:/Project/QR-Ordering-PV/src/components/owner/OwnerHeaderPills.tsx) | Thêm tab `'reports'` (`Báo cáo`) với biểu tượng `BarChart3`. |
| **Owner Dashboard Page** | [page.tsx](file:///e:/Project/QR-Ordering-PV/src/app/(owner)/dashboard/page.tsx) | Bổ sung `'reports'` vào `validTabs` cho query param `?tab=reports`. |
| **OwnerShell Integration** | [OwnerShell.tsx](file:///e:/Project/QR-Ordering-PV/src/components/owner/OwnerShell.tsx) | Lazy-load `DailyRevenueReportView` với `next/dynamic` khi `activeTab === 'reports'`. |

---

## 3. Ma trận Kiểm thử Thực tế & Bằng chứng QA (Test Matrix)

| Hạng mục kiểm tra | Phạm vi | Kết quả | Bằng chứng / Lệnh thực thi |
|---|---|:---:|---|
| **Date Utils & Formatting** | `Asia/Ho_Chi_Minh`, yesterday, future dates, `formatVnd` | **PASS** | `tests/ui/owner/daily-revenue-report.test.ts` (5/5) |
| **CSV Security & Encoding** | UTF-8 BOM `\uFEFF`, Formula Injection (`=`, `+`, `-`, `@`) | **PASS** | `tests/ui/owner/daily-revenue-report.test.ts` (3/3) |
| **Summary Cards UI** | Net collected, Gross sales, Paid orders, Items sold | **PASS** | `tests/ui/owner/daily-revenue-report.test.ts` (1/1) |
| **Reconciliation Banner** | Discrepancy, Unallocated Adjustments, Refund warnings | **PASS** | `tests/ui/owner/daily-revenue-report.test.ts` (4/4) |
| **Category Breakdown Table** | Sort, percentage bar, null fallback "Chưa phân loại" | **PASS** | `tests/ui/owner/daily-revenue-report.test.ts` (3/3) |
| **Channels & Payment Methods**| Dine-in vs Takeaway, Cash vs Transfer | **PASS** | `tests/ui/owner/daily-revenue-report.test.ts` (2/2) |
| **Loading Skeleton (CLS=0)** | Placeholder cấu trúc khớp 1:1 với giao diện dữ liệu | **PASS** | `tests/ui/owner/daily-revenue-report.test.ts` (1/1) |
| **Report View Date States** | Header render, Quick chips, Future Date warning banner | **PASS** | `tests/ui/owner/daily-revenue-report.test.ts` (2/2) |
| **Toàn bộ UI Unit/Component** | 42 test files, 434 tests không có regression | **PASS** | `npx vitest run --config tests/ui/vitest.config.mts` |
| **Backend Integration (DB)** | Dine-in 1 session settlement, takeaway midnight, cross-store | **PASS** | `npx vitest run --config tests/integration/vitest.config.mts tests/integration/reports/daily-revenue.test.ts` (3/3) |
| **TypeScript Typecheck** | Next.js typegen + `tsc --noEmit` | **PASS** | `npm run typecheck` (0 errors) |
| **ESLint Validation** | `eslint . --max-warnings=0` | **PASS** | `npm run lint` (0 warnings, 0 errors) |
| **Real Browser E2E (Chromium)**| Đăng nhập chủ quán -> Click Báo cáo -> Header -> Chips -> Kênh -> Chọn ngày 2099-01-01 -> Hiện cảnh báo tương lai -> Bấm 'Xem hôm nay' -> Bấm 'Hôm qua' -> Console sạch | **PASS** | `node tests/ui/owner/daily-revenue-browser-qa.mjs` (Lưu 2 ảnh chụp: `daily-revenue-today.png`, `daily-revenue-future.png`) |

---

## 4. Chi tiết Kiểm thử Trình duyệt Thực tế (Real Chromium Browser QA)

Script kiểm thử trình duyệt [daily-revenue-browser-qa.mjs](file:///e:/Project/QR-Ordering-PV/tests/ui/owner/daily-revenue-browser-qa.mjs) đã chạy trực tiếp trên môi trường máy chủ cục bộ với tài khoản chủ quán bootstrap (`admin@gmail.com`):

```
=== BẮT ĐẦU TEST TRÌNH DUYỆT THỰC TẾ: BÁO CÁO DOANH THU CUỐI NGÀY ===
1. Điều hướng đến trang đăng nhập: http://localhost:3000/login
2. Điền thông tin đăng nhập chủ quán
3. Chờ chuyển hướng đến trang /dashboard
✓ Đã đăng nhập thành công vào Dashboard
4. Nhấp vào tab 'Báo cáo' trên navigation bar
✓ Đã chuyển sang tab Báo cáo
5. Kiểm tra Tiêu đề và Múi giờ Asia/Ho_Chi_Minh
✓ Tiêu đề hiển thị đúng: Báo cáo doanh thu cuối ngày
✓ Múi giờ chuẩn xác: Asia/Ho_Chi_Minh
6. Kiểm tra nút chọn ngày nhanh và bộ lọc kênh
✓ Các chip ngày và bộ lọc kênh hiển thị đầy đủ
7. Kiểm tra nút Làm mới và Xuất CSV
✓ Nút Làm mới và Xuất CSV hiển thị đầy đủ
✓ Đã lưu ảnh chụp màn hình hôm nay: tests/ui/owner/daily-revenue-today.png
8. Kiểm tra hành vi khi chọn ngày tương lai (2099-01-01)
✓ Thông báo ngày tương lai hiển thị đúng
✓ Đã lưu ảnh chụp màn hình tương lai: tests/ui/owner/daily-revenue-future.png
9. Nhấp 'Xem hôm nay' để quay về ngày kinh doanh hiện tại
✓ Đã quay lại ngày hôm nay: 2026-10-26
10. Thử nghiệm nhấp chip 'Hôm qua'
✓ Đã chuyển sang hôm qua: 2026-10-25
11. Kiểm tra Console Errors
✓ Không có lỗi console runtime nào!
=== BROWSER QA ACCEPTANCE: TOÀN BỘ CÁC BƯỚC ĐẠT 100% PASS ===
```

### Các trạng thái UI quan sát được:
1. **Trạng thái ngày hiện tại**: Giao diện tiêu đề chuẩn, nút bấm thao tác nhanh gọn, nhãn múi giờ `Asia/Ho_Chi_Minh` sắc nét với màu xanh ngọc `#35977D` và `#1D725E`.
2. **Trạng thái ngày tương lai**: Khi chọn `2099-01-01`, hệ thống hiển thị banner lịch tương lai với thông điệp:
   > *"Hệ thống chỉ thống kê doanh thu cho các ngày kinh doanh đã diễn ra. Vui lòng chọn ngày hôm nay hoặc các ngày trước đó để xem báo cáo."* kèm nút hành động *"Xem hôm nay"*.
3. **Thao tác một chạm**: Nhấp *"Xem hôm nay"* lập tức đưa bộ chọn ngày trở lại `2026-10-26`. Nhấp *"Hôm qua"* chuyển ngay sang `2026-10-25`.

---

## 5. Điểm Phối hợp & Lưu ý Backend Codex

1. **Khớp nối Contract hoàn hảo**:
   - Schema RPC PostgreSQL `r01_owner_daily_revenue` trả về cấu trúc gồm `totals`, `categories`, `channels`, `paymentMethods`, và `reconciliation`.
   - Frontend đã map chính xác các trường `netCollected`, `grossItemSales`, `attributedNet`, `quantity`, `paidOrderCount` và xử lý an toàn trường hợp `categoryName = null` -> `"Chưa phân loại"`.
2. **Lưu ý nhỏ về Route Validation trong `src/app/api/owner/reports/daily-revenue/route.ts`**:
   - Trong route hiện tại: `if (entries.length > 2 || new Set(entries.map(([key]) => key)).size !== entries.length) throw new ApiFault("VALIDATION_ERROR");`.
   - Nếu client gửi đồng thời cả 3 tham số: `date`, `channel`, và `format=csv`, thì `entries.length` là `3`, sẽ bị chặn nhầm bởi điều kiện `> 2`. Khuyến nghị Codex nâng ngưỡng thành `entries.length > 3`.
3. **Tính trung thực kế toán**:
   - Khi `order_items` chưa có snapshot danh mục lịch sử hoặc thiếu sổ cái hoàn tiền (`refund ledger`), backend trả cảnh báo qua `warnings: ['refundSupport=false']`.
   - Frontend hiển thị cảnh báo đối soát rõ ràng và không tự ý ép tổng danh mục khớp với tổng thực thu nếu chưa qua giải trình.

---

## 6. Kết luận Mức độ Sẵn sàng (Release Readiness)

| Môi trường | Đánh giá | Ghi chú |
|---|:---:|---|
| **Local App / Owner UI** | **READY / PASS** | Toàn bộ UI, navigation, client adapter, export CSV, unit test và browser QA đạt 100% PASS. |
| **Local DB Integration** | **READY / PASS** | Khớp 100% RPC `r01_owner_daily_revenue` và integration test 3/3 PASS trên Supabase Docker cục bộ. |
| **Staging / Production** | **PENDING DEPLOYMENT** | Chờ lệnh triển khai hạ tầng backend & migration lên production Supabase từ quản trị viên. Không có rủi ro phá vỡ tương thích (breaking changes). |
