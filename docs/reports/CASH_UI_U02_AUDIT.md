# CASH_UI_U02_AUDIT — Khảo sát & Bản đồ thành phần UI Phở Việt

**Phiên bản:** U02 (Gemini UI)  
**Ngày thực hiện:** 2026-10-30  
**Vai trò:** Gemini — Phụ trách duy nhất giao diện (React 19 / Next.js Client Components / Tailwind CSS / shadcn/ui).  
**Nguyên tắc cốt lõi:** Không chỉnh sửa backend, DB schema, migration, RPC, webhook payment, business rules hay RLS.

---

## 1. Ngữ cảnh & Ba vị trí tham chiếu thực tế

Theo 3 ảnh chụp thực tế và codebase hiện hữu:

1. **Vị trí 1 (Ảnh 1 — Dashboard Chủ quán → Đơn hàng):**
   - **Hiện trạng trước sửa:** Trên đầu màn hình `OwnerOrdersView` có nút xanh `Đặt hộ Mang đi · Tiền mặt`. Khi bấm, toàn bộ màn hình chuyển sang form `OwnerCashOrdering` để chủ quán chọn món và đặt hộ thay khách.
   - **Vấn đề:** Khách hàng cần tự đặt món trên thiết bị của họ. Việc mở luồng đặt hộ từ dashboard gây nhầm lẫn quy trình và phá vỡ luồng QR tự phục vụ.
   - **Quyết định:** Loại bỏ 100% nút này, state liên quan (`cashMenu`, `openingCash`), prop `ownerCashEnabled` và toàn bộ component `OwnerCashOrdering.tsx` cùng hook `use-owner-cash-checkout.ts`.

2. **Vị trí 2 (Ảnh 2 — Bottom Drawer Thanh toán VietQR của khách mang đi):**
   - **Hiện trạng trước sửa:** Khách đặt mang đi qua giỏ hàng → mở drawer thanh toán `TakeawayPaymentView`. Màn hình hiển thị mã VietQR động, bộ đếm ngược, panel trạng thái chờ ngân hàng và nút "Tôi đã chuyển khoản / Kiểm tra trạng thái". Chưa có tùy chọn thanh toán tiền mặt trực tiếp tại quầy.
   - **Quyết định:** Bổ sung thẻ lựa chọn "Thanh toán tiền mặt tại quầy" đồng bộ thiết kế Minimal Emerald. Khi khách chọn, giao diện chuyển sang trạng thái trung gian chờ chủ quán xác nhận với nội dung: *"Vui lòng thanh toán trực tiếp cho chủ quán. Đơn sẽ được xác nhận sau khi chủ quán nhận đủ tiền mặt."* Tuyệt đối không có nút để khách tự bấm chuyển thành PAID.

3. **Vị trí 3 (Ảnh 3 — Dashboard Chủ quán → Đơn hàng → tab Thanh toán / Panel chi tiết):**
   - **Hiện trạng trước sửa:** Chủ quán mở tab Thanh toán (`view="exceptions"`), chọn một đơn Mang đi trạng thái `Chờ thanh toán` (`pending_payment`). Panel bên phải (`OrderDetailPanel`) chỉ hiển thị thông báo *"Đang chờ khách thanh toán VietQR"*, không có hành động để chủ quán thu và xác nhận tiền mặt.
   - **Quyết định:** Bổ sung nút hành động nổi bật `Xác nhận đã nhận tiền mặt` (nếu đơn đủ điều kiện `canConfirmCash`). Khi bấm, mở modal xác nhận ngắn `TakeawayCashConfirmDialog` nêu rõ số tiền và mã đơn để chống bấm nhầm. Gọi API `POST /api/owner/orders/:id/confirm-cash-payment` và cập nhật realtime/local state.

---

## 2. Bản đồ File & Phân định phạm vi

### 2.1. File bị xóa / thu hồi hoàn toàn (Dead Presentation Code)
| File | Loại | Lý do xử lý |
|---|---|---|
| `src/components/owner/orders/OwnerCashOrdering.tsx` | Component | Giao diện đặt hộ độc lập từ dashboard của nhánh H01 cũ; không còn điểm gọi. Đã xóa. |
| `src/components/owner/orders/use-owner-cash-checkout.ts` | Hook | Hook quản lý cart/checkout giả lập cho chủ quán đặt hộ; có chứa `localStorage` intent. Đã xóa. |

### 2.2. File khôi phục nguyên bản (Restored to Clean Customer Flow)
| File | Thay đổi khôi phục |
|---|---|
| `src/components/customer/cart/CartSheet.tsx` | Loại bỏ các props `checkout?: DineInCheckoutInstance`, `ownerCash?: boolean`, `onBeforeReview?: () => Promise<void>` vốn bị H01 cấy ghép để phục vụ đặt hộ. Trả lại đúng giỏ hàng chuẩn của khách. |
| `src/components/customer/cart/PreCheckoutReview.tsx` | Loại bỏ nhánh `ownerCash ? ... : ...` và nút "Đã nhận tiền mặt · Xác nhận đơn" bị cài trong màn hình review của khách. Khôi phục nguyên trạng luồng checkout takeaway bình thường. |

### 2.3. File chỉnh sửa (Modified UI Components & Client Adapters)
| File | Mục đích sửa đổi |
|---|---|
| `src/app/(owner)/dashboard/page.tsx` | Bỏ prop `ownerCashEnabled={process.env.OWNER_TAKEAWAY_CASH_ENABLED === 'true'}` truyền vào `<OwnerShell>`. |
| `src/components/owner/OwnerShell.tsx` | Bỏ prop `ownerCashEnabled` khỏi `OwnerShellProps` và lời gọi `<OwnerOrdersView>`. |
| `src/components/owner/orders/OwnerOrdersView.tsx` | Bỏ nút "Đặt hộ Mang đi · Tiền mặt", bỏ state `cashMenu`, `openingCash`. Tích hợp `TakeawayCashConfirmDialog` và callback `onOpenCashConfirm`. |
| `src/components/owner/orders/OrderDetailPanel.tsx` | Bổ sung prop `onOpenCashConfirm`. Thêm CTA `Xác nhận đã nhận tiền mặt` trong box `pending_payment` cho đơn takeaway. Hiển thị phương thức `Đã thanh toán Tiền mặt` khi order đã hoàn tất tiền mặt. |
| `src/components/owner/orders/OrderQueueCard.tsx` | Hiển thị badge `[Tiền mặt]` bên cạnh `[Mang đi]` khi `order.cashPaymentRequested === true`. |
| `src/components/owner/orders/use-owner-order-actions.ts` | Thêm state `cashConfirmingOrder`, hàm `handleOpenCashConfirm` và `handleConfirmCashPayment` gọi API với stable `requestId`. Xử lý các mã lỗi 409, 401, 403, 500. |
| `src/components/customer/payment/TakeawayPaymentView.tsx` | Tích hợp chế độ `paymentMode` ('payos' \| 'cash'). Thêm thẻ lựa chọn tiền mặt, panel hướng dẫn tiền mặt, gọi `requestTakeawayCashPayment`. Thêm auto-transition sang tracking khi server báo `paid`. |
| `src/components/customer/payment/PaymentStatusPanel.tsx` | Bổ sung prop `isCashWaiting?: boolean`. Khi `isCashWaiting=true`, hiển thị đúng thông báo yêu cầu nộp tiền mặt cho chủ quán. Khôi phục hỗ trợ `retryLabel`/`isRetrying` cho trạng thái `expired`. |
| `src/components/customer/payment/types.ts` | Thêm `isCashWaiting?: boolean` vào `PaymentStatusPanelProps`. |
| `src/features/orders/api-client.ts` | Thêm hàm typed client `requestTakeawayCashPayment(orderId, { requestId })` gọi `POST /api/public/orders/:id/request-cash-payment`. |
| `src/features/owner/api-client.ts` | Thêm hàm typed client `confirmOwnerCashPayment(orderId, { requestId, receivedConfirmed: true })` gọi `POST /api/owner/orders/:id/confirm-cash-payment`. |

### 2.4. File mới tạo (New UI Component & Test)
| File | Mục đích |
|---|---|
| `src/components/owner/orders/TakeawayCashConfirmDialog.tsx` | Hộp thoại xác nhận đã thu đủ tiền mặt (có modal container, bẫy phím Escape, chống nhấp đúp, giữ nguyên `requestId` khi timeout/mất mạng). |
| `tests/ui/customer/cash-ui-u02.test.ts` | Bộ kiểm thử tự động UI gồm 11 test cases xác nhận 4 yêu cầu nghiệp vụ chính. |

---

## 3. Thành phần & Cơ chế tái sử dụng (Reused Assets)
- **Design Tokens:** Sử dụng mã màu thương hiệu `#1D725E` (emerald chính), `#35977D` (accent), `#E8F4F0` (light background), `#C6E7DC` (border), `#FAFBFB`, `#F5F6F5`.
- **Hệ thống Icon:** Dùng trực tiếp bộ icon `lucide-react` sẵn có (`Banknote`, `Clock`, `CheckCircle2`, `Loader2`, `AlertTriangle`, `ShoppingBag`).
- **Realtime & Polling:** Tái sử dụng toàn bộ hook `useAuthorizedSnapshot` (polling 5s và private channel) trong `use-takeaway-payment.ts`, cùng hàm ánh xạ `paymentUiFromOrder`. Khi backend cập nhật order thành `accepted` + intent `paid`, drawer tự động chuyển sang view thành công mà không cần tạo component mới.
- **Màn hình theo dõi đơn:** Sử dụng trực tiếp `OrderTrackingView` (`/order/[id]`) có sẵn của hệ thống.

