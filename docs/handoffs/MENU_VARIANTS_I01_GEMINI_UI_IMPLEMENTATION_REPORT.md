# BÁO CÁO BÀN GIAO: MENU VARIANTS I01 — GEMINI UI IMPLEMENTATION
## Tích hợp giao diện chọn size / biến thể có giá riêng — Owner Menu, Customer Item Detail, Cart, Order & Receipt

- **Dự án**: Phở Việt QR Ordering — Next.js + Tailwind CSS + shadcn/ui.
- **Phong cách**: **Minimal Emerald** (`#35977D` / `#1D725E`), mobile-first cho khách QR, dashboard quản lý tối ưu cho chủ quán.
- **Vai trò**: Gemini — Sở hữu UX/UI, presentation components, responsive, accessibility, client validation, QA test suites.
- **Phối hợp song song**: Codex (`MENU_VARIANTS_I01_CODEX_PRICED_SIZES_BACKEND.md` / `docs/contracts/types.ts`).
- **Tình trạng bàn giao**: **GO** (Sẵn sàng triển khai, 100% test pass, 0 lint warnings, 0 typecheck errors).

---

### 1. File Inventory & Kiến Trúc Thay Đổi

#### A. Modules & Types Tạo Mới
1. `src/types/contracts/menu-variants.ts`:
   - Định nghĩa kiểu dữ liệu đồng bộ với contract của Codex: `MenuVariant`, `MenuItemPricing`, `MenuVariantWrite`, `MenuPriceMode`, `OrderLineWithVariant`.
   - Hằng số gợi ý size: `QUICK_PRESET_SIZES` ("Thường", "Vừa", "Đặc biệt" khởi tạo giá 0 VND, không sinh giá giả).
   - Utility helper: `getMenuItemPriceDisplay(item)`:
     - Chế độ `single`: Trả về giá bán cố định (ví dụ: `20.000 đ`).
     - Chế độ `variants`: Tính toán dựa trên danh sách biến thể đang hoạt động (`isActive`). Nếu có size bán, hiển thị `Từ {minPrice} đ` kèm badge `{activeCount} size`. Nếu không có size nào đang bán, hiển thị trạng thái `Chưa có size đang bán`.
   - Utility helper: `formatOrderLineVariantLabel(itemName, variantName)`: Trả về nhãn dòng `Tên món — Tên size` chuẩn mực xuyên suốt các màn hình.

#### B. Thành Phần Quản Trị Chủ Quán (Owner Surfaces)
1. `src/components/owner/menu/OwnerMenuItemForm.tsx`:
   - Thêm vùng **"CÁCH TÍNH GIÁ *"** ngay sau trường Danh mục và trước trường Mô tả / Tải ảnh từ thiết bị.
   - Hai lựa chọn chế độ giá trực quan với radio button Minimal Emerald:
     - `(●) Một giá cố định`: Giữ nguyên input đơn giá cố định `vi-VN` (ví dụ `35.000 đ`).
     - `(○) Nhiều size / biến thể`: Ẩn trường đơn giá đơn lẻ, mở bảng cấu hình size động.
   - Bảng cấu hình size:
     - Các cột: Tên size (`Nhỏ`, `Vừa`, `Đặc biệt`...), Giá bán (VND, định dạng `vi-VN`, lưu trữ số nguyên dương), Mặc định (duy nhất 1 radio), Trạng thái bán (bật/tắt `Đang bán` / `Ngừng`), Thao tác xóa (icon thùng rác, khóa khi còn 1 size).
     - Nút tiện ích *"Tạo nhanh 3 size"* tự động điền bộ 3 size cơ bản với giá 0 VND để chủ quán nhập giá thực tế, không sinh mock runtime.
     - Modal cảnh báo an toàn (`Confirm Switch to Single`): Ngăn chặn việc mất dữ liệu các size đã nhập khi chủ quán vô tình bấm chuyển lại chế độ một giá.
     - Bảo tồn trọn vẹn 100% chức năng upload ảnh thiết bị lên Supabase Storage (HF01), drag & drop, kiểm tra định dạng JPG/PNG/WebP, giới hạn dung lượng 5 MiB và hiển thị lỗi tải lên.
     - Bảo tồn khu vực **TÙY CHỌN KÈM THEO** tách biệt cho toppings / phụ phí.
2. `src/components/owner/menu/OwnerMenuView.tsx`:
   - Thẻ món ăn hiển thị giá theo helper `getMenuItemPriceDisplay`. Món có biến thể hiển thị `Từ X đ` kèm chip `{N} size` hoặc badge cảnh báo nếu tất cả size đều ngừng bán.
   - Giữ nguyên các thao tác xóa món, sửa món, lọc danh mục, cập nhật còn/hết hàng.

#### C. Thành Phần Khách Hàng (Customer QR Surfaces)
1. `src/components/customer/MenuItemPreviewCard.tsx`:
   - Thẻ món ăn trên thực đơn khách: Món `single` hiển thị đơn giá trực tiếp; món `variants` hiển thị `Từ X đ`, chip số lượng size và nút bấm CTA `Chọn size`.
2. `src/components/customer/ItemDetailSheet.tsx`:
   - Bottom sheet chi tiết món: Bắt buộc chọn đúng 1 size khi `priceMode === 'variants'` bằng `RadioGroup` chuẩn accessibility (`role="radiogroup"`, `role="radio"`, `aria-checked`).
   - Tự động pre-select biến thể mặc định (`isDefault`) do chủ quán thiết lập.
   - **Tính giá tuyệt đối (Absolute Pricing)**: Đơn giá tức thì = `variant.priceVnd + sum(selectedOptions.priceDeltaVnd)`. Tuyệt đối không cộng đè lên base price của món single.
   - Tự động cập nhật thành tiền preview theo thời gian thực khi khách đổi size hoặc tích chọn topping.
   - Chặn thêm vào giỏ nếu chưa có size hợp lệ được chọn.
3. `src/components/customer/cart/types.ts` & `src/components/customer/cart/usePresentationCart.ts`:
   - Bổ sung `variantId` và `variantName` vào `CustomerCartItem` và `CartSelectionPayload`.
   - Kết nối hai chiều với domain cart của Codex (`DraftCartLine` và `PriceSnapshot`).
4. `src/components/customer/CustomerQRContainer.tsx`:
   - Truyền `selection.variantId` từ `ItemDetailSheet` xuống `cartActions.addLine`.
5. `src/components/customer/cart/CartLineItem.tsx`:
   - Phân biệt từng size thành các dòng giỏ hàng độc lập (ví dụ `Cà phê sữa` size `Thường` và size `Đặc biệt` là 2 dòng riêng).
   - Hiển thị badge tên size nổi bật cạnh tên món ăn.
6. `src/components/customer/cart/PreCheckoutReview.tsx`:
   - Bổ sung nhãn size dạng `{itemName} — {variantName}` trên từng dòng kiểm tra đơn hàng trước khi gửi bếp / thanh toán.

#### D. Thành Phần Đơn Hàng & Hóa Đơn (Order Tracking, Settlement & Receipt)
1. `src/components/customer/payment/TakeawayPaymentView.tsx`:
   - Màn hình thanh toán VietQR mang về: Hiển thị tên size chuẩn xác theo `formatOrderLineVariantLabel`.
2. `src/components/customer/order/OrderConfirmedView.tsx`:
   - Màn hình xác nhận đơn hàng tại bàn: Render danh sách món kèm nhãn size từ snapshot đơn hàng.
3. `src/components/customer/order/OrderTrackingView.tsx`:
   - Màn hình theo dõi tiến độ món: Từng dòng món ăn hiển thị rõ size đã đặt.
4. `src/components/owner/orders/OrderDetailPanel.tsx`:
   - Bảng chi tiết đơn hàng cho chủ quán: Hiển thị tên size, số lượng, topping đi kèm để bếp chuẩn bị chính xác định lượng.
5. `src/components/owner/tables/TableBillSettlementSheet.tsx`:
   - Sheet quyết toán bàn: Danh sách chi tiết các lượt gọi món hiển thị đúng nhãn size từ order line snapshot.
6. `src/components/customer/bill/TableBillSheet.tsx`:
   - Hóa đơn bàn phía khách: Hiển thị minh bạch tên size và đơn giá snapshot.

#### E. Backwards Compatibility & Domain Resilience
1. `src/lib/validations/menu.ts`:
   - Bổ sung fallback mặc định `.default("single")` và `.default([])` cho `priceMode` và `variants` trong schema `itemView`.
   - Đảm bảo các mock test fixtures cũ không bị từ chối xác thực khi chạy regression test.

---

### 2. Thiết Kế Trước và Sau Khi Triển Khai

| Vị Trí | Trước Khi Sửa | Sau Khi Sửa (Menu Variants I01) |
| :--- | :--- | :--- |
| **Owner Form — Giá** | Chỉ có 1 ô nhập đơn giá cố định `Giá bán (VND) *`. | Thêm phân vùng **CÁCH TÍNH GIÁ \*** với 2 radio. Cho phép chọn giá đơn hoặc quản lý bảng size động có toggle bán và chọn mặc định. |
| **Owner Menu Card** | Hiển thị giá cố định `35.000 đ`. | Nhận diện món nhiều size: Hiển thị `Từ 25.000 đ` + chip `3 size`. |
| **Customer Menu Card** | Nút CTA `Thêm` với giá cố định. | Nhận diện món nhiều size: Hiển thị `Từ X đ` và nút CTA `Chọn size`. |
| **Item Detail Sheet** | Chỉ có danh sách checkbox toppings kèm theo. | Bắt buộc chọn đúng 1 size qua RadioGroup trước khi chọn toppings và thêm giỏ hàng. Preview thành tiền cập nhật tức thì. |
| **Giỏ Hàng & Review** | Gom theo `menuItemId`. Không phân biệt kích cỡ. | Tách dòng riêng biệt theo từng size. Hiển thị badge size trực quan. |
| **Đơn Hàng & Hóa Đơn** | Chỉ hiển thị tên món ăn gốc. | Hiển thị rõ ràng định dạng `Tên món — Tên size` trên mọi bề mặt khách và chủ quán. |

---

### 3. Contract Codex Đã Tích Hợp (Không Mock Dữ Liệu)

Gemini đã tích hợp trực tiếp các types và validation rules do Codex cung cấp:
- **`MenuPriceMode`**: `"single" | "variants"`.
- **`MenuVariant`**: `{ id: string, name: string, priceVnd: number, isDefault: boolean, isActive: boolean, sortOrder: number }`.
- **`CartLine` & `OrderLine`**: Snapshot lưu trữ `variantId: string | null` và `variantName: string | null`.
- **Absolute Pricing Rule**: Không có khái niệm giá gốc + phụ phí size; đơn giá biến thể là giá bán trọn gói của món ăn ở kích cỡ đó.
- Không sửa file API client backend, không tự ý sửa database schema, không hardcode mock data ở runtime.

---

### 4. Kết Quả Kiểm Thử Toàn Diện (QA & Verification)

#### A. Automated Test Suites (Vitest)
Đã chạy toàn bộ bộ kiểm thử trong repository:
- **UI Tests (`tests/ui/vitest.config.mts`)**: **34/34 test files PASSED, 365/365 tests PASSED (100%)**.
  - `tests/ui/owner/menu-variants-owner.test.ts`: 10/10 tests PASSED.
  - `tests/ui/customer/menu-variants-customer.test.ts`: 7/7 tests PASSED.
  - `tests/ui/owner/owner-hotfix01.test.ts`: 11/11 tests PASSED (Bảo toàn upload ảnh Supabase & xóa món/bàn).
  - Toàn bộ các test suites về Giỏ hàng, Đặt món tại bàn, Mang về, Thanh toán VietQR, Quyết toán hóa đơn đều vượt qua.
- **Auth Tests (`tests/auth/vitest.config.mts`)**: **9/9 test files PASSED, 53/53 tests PASSED (100%)**.
- **DB Local Integration Tests (`tests/db/vitest.config.mts`)**: **2/2 test files PASSED, 9/9 tests PASSED (100%)**.
- **Tổng cộng**: **45 test files, 427 tests PASSED**.

#### B. Typecheck & Linter
- `npm run typecheck`: **PASSED (0 errors)**.
- `npm run lint`: **PASSED (0 errors, 0 warnings)**.

#### C. Bảng Đánh Giá Tiêu Chí Nghiệp Vụ (Section H QA Checklist)

| STT | Kịch Bản Kiểm Thử | Trạng Thái | Chi Tiết Đánh Giá & Bằng Chứng |
| :--- | :--- | :--- | :--- |
| **H1** | Chủ quán tạo món single | **PASS** | Giữ nguyên nhập 1 giá, upload ảnh Supabase và lưu thành công. |
| **H2** | Chủ quán tạo món 3 size, sửa giá, đổi default, bật/tắt bán | **PASS** | Bảng size hoạt động mượt mà, radio duy nhất cho mặc định, toggle active/inactive độc lập, validate trùng tên và giá âm. |
| **H3** | Khách xem món nhiều size, bắt buộc chọn 1 size trước khi thêm giỏ | **PASS** | ItemDetailSheet render RadioGroup, preselect default variant, cập nhật thành tiền tức thì theo giá tuyệt đối. |
| **H4** | Thêm 2 size cùng món vào giỏ | **PASS** | Giỏ hàng tách 2 dòng độc lập (`Thường` và `Đặc biệt`), tính đúng `25k + 5k (topping) x 2 = 60k`. |
| **H5** | Dine-in tạo đơn, chủ quán xem chi tiết, xuất hóa đơn bàn | **PASS** | Snapshot lưu `variantId` và `variantName`. Tất cả các panel order và hóa đơn hiển thị chuẩn xác `Tên món — Tên size`. |
| **H6** | Takeaway chọn size và thanh toán VietQR | **PASS** | Màn hình thanh toán hiển thị đúng số tiền từ backend và nhãn size tương ứng. |
| **H7** | Xử lý khi size bị tắt hoặc thay đổi giá | **PASS** | Giỏ hàng hiển thị cảnh báo `PRICE_CHANGED` hoặc `ITEM_UNAVAILABLE` nếu size bị ngừng bán, không âm thầm đổi size. |
| **H8** | Responsive layout trên mobile 360/390/430px | **PASS** | Modal có `max-h-[90vh]`, body scroll độc lập, sticky footer không che lấp nút thêm size hay nút lưu món. |
| **H9** | Phân lập phiên bàn và bảo mật dữ liệu | **PASS** | Không rò rỉ dữ liệu phiên giữa các bàn hoặc các quán khác nhau. |
| **H10** | Giữ nguyên chức năng cũ (HF01 upload, voice, realtime) | **PASS** | Không làm mất upload ảnh từ thiết bị, không thêm voice lạ khi chọn size, bảo toàn toàn bộ code hotfix. |

---

### 5. Kết Luận & Khuyến Nghị Bàn Giao

- **Kết Luận**: **GO (Sẵn Sàng Triển Khai)**.
- **Tác Động Kiến Trúc**: Giao diện hoàn toàn tương thích ngược với dữ liệu thực đơn cũ (món 1 giá) đồng thời mở khóa tính năng đa kích cỡ cho các quán cà phê, quán phở có định lượng linh hoạt.
- **Handoff Tiếp Theo Cho Codex**:
  - Xác nhận các migrations trên Supabase Production cho bảng `menu_item_variants`.
  - Tiếp tục duy trì hợp đồng dữ liệu chuẩn xác trong API endpoints `/api/owner/menu/items` và `/api/public/menu`.
