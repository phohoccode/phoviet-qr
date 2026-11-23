# KDS B01 — Gemini Frontend Implementation Report
**Passive Multi-Order Kitchen Display — TV UI + Minimal Admin Integration**
**Dự án**: Phở Việt QR Ordering & Kitchen Display System (KDS B01)  
**Tác giả**: Senior Product Designer & Frontend Engineer (Gemini)  
**Thời gian hoàn thành**: 2026-11-23  
**Hợp đồng API tham chiếu**: `docs/handoffs/KDS_B01_API_CONTRACT.md` (Codex B01)

---

## 1. Tổng quan & Mục tiêu hoàn thành

Gói công việc **KDS B01** bổ sung giao diện màn hình bếp thụ động (Passive Kitchen Display System) hiển thị chuyên dụng trên TV 16:9 1080p, 1366×768, tablet landscape và màn hình bếp chuyên dụng của thương hiệu **Phở Việt**:
- **Bếp không chạm màn hình**: Bếp chỉ xem (read-only), không cần chuột hay bàn phím, hoàn toàn không có nút nghiệp vụ claim, ready, complete hoặc cancel trên giao diện TV.
- **Điều phối tập trung tại Admin**: Nhân viên điều phối dùng Admin POS hiện có để nhận đơn theo đúng thứ tự FIFO (nhiều đơn cùng lúc vào trạng thái `preparing`) và xác nhận "Đã làm xong" riêng từng đơn.
- **Realtime tự động**: Khi Admin nhận thêm đơn, đơn mới trượt nhẹ xuất hiện trên TV; khi đơn xong (ready) hoặc bị hủy (C01 cancel), đơn lập tức rời khỏi màn hình bếp.
- **Khả năng phục hồi mạng cao**: Khi mất mạng hoặc mạng gián đoạn, KDS giữ nguyên bản chụp gần nhất được đánh dấu "Dữ liệu cũ" (stale) kèm cảnh báo rõ ràng; tự động kết nối lại và đồng bộ mà không cần reload trang.

---

## 2. Danh sách Files đã tạo mới & Cập nhật

### 2.1. Routes & Giao diện TV KDS (`src/app/kitchen/` & `src/components/kitchen/`)
| File | Loại | Mô tả nghiệp vụ |
|---|---|---|
| `src/app/kitchen/layout.tsx` | Layout | Root layout độc lập cho KDS: nền tối `#0F1412`, tách biệt khỏi shell khách và admin. |
| `src/app/kitchen/page.tsx` | Page | Chuyển hướng tự động `/kitchen` sang `/kitchen/display`. |
| `src/app/kitchen/display/page.tsx` | Page | Server component mount `<KitchenDisplayView />` ở chế độ `force-dynamic`. |
| `src/components/kitchen/KitchenDisplayView.tsx` | Component | View trung tâm KDS: kết nối `useKitchenSnapshot`, quản lý fullscreen, render Header, Banner cảnh báo, Lưới thẻ đơn hoặc Empty state. |
| `src/components/kitchen/KitchenHeader.tsx` | Component | Header TV tối giản: Logo Phở Việt, Huy hiệu "KDS Bếp", số đơn "Đang làm: X đơn", đồng hồ số live (HH:mm:ss), huy hiệu realtime và nút toàn màn hình. Không lộ thông tin khách hay thanh toán. |
| `src/components/kitchen/KitchenTicketCard.tsx` | Component | Thẻ phiếu chế biến: Số ticket cực lớn (`#001`), phân biệt Bàn XX / Mang đi, thời gian bắt đầu, cảnh báo nếu chờ > 15 phút, ghi chú đơn, danh sách dòng món, không có nút hành động. |
| `src/components/kitchen/KitchenItemLine.tsx` | Component | Dòng món ăn: Số lượng lớn (`2×`), tên món in đậm, variant size (`Tô Lớn`), danh sách topping tag (`+ Trứng chần`), ghi chú chế biến nổi bật màu vàng hổ phách. |
| `src/components/kitchen/KitchenEmptyState.tsx` | Component | Trạng thái không có đơn: "Chưa có đơn đang chế biến — Đang chờ nhân viên nhận đơn từ hàng đợi điều phối". |
| `src/components/kitchen/KitchenOfflineBanner.tsx` | Component | Cảnh báo mất mạng/dữ liệu stale: "Mất kết nối — dữ liệu có thể chưa cập nhật", hiển thị thời điểm snapshot gần nhất và nút thử lại. |
| `src/components/kitchen/KitchenConnectionBadge.tsx` | Component | Huy hiệu trạng thái kết nối mạng: Trực tuyến (Realtime), Đang kết nối, Tự đồng bộ (6s fallback), Mất mạng, Chưa đăng nhập. |
| `src/components/kitchen/KitchenDeviceLogin.tsx` | Component | Màn hình đăng nhập thiết bị KDS bằng tài khoản `public.kds_devices` qua `POST /api/kitchen/auth` khi chưa có session. |
| `src/components/kitchen/types.ts` | Types/Utils | Kiểu dữ liệu KDS, hàm `formatTicketNo` (`#028`) và `formatClaimedTime` tính thời gian trôi qua. |

### 2.2. Tích hợp Admin Tối giản (`src/components/owner/orders/`)
| File | Thay đổi | Chi tiết |
|---|---|---|
| `src/components/owner/orders/QueueHeader.tsx` | Bổ sung link | Thêm nút/link `"Màn hình bếp"` mở `/kitchen/display` trong tab mới (`target="_blank"`, `rel="noopener noreferrer"`) với icon `Tv`. |
| `src/components/owner/orders/use-owner-order-actions.ts` | Loading per-order | Bổ sung `pendingActionOrderId` tracking ID của đơn đang bấm "Đã làm xong", chống double submit, hỗ trợ xử lý xung đột 409 khi có người khác đổi trạng thái. |
| `src/components/owner/orders/OrderDetailPanel.tsx` | Per-order ready state | Nhận `pendingActionOrderId`, áp dụng spinner loading chỉ riêng trên thẻ đơn đang cập nhật, khóa nút ngăn click kép. |
| `src/components/owner/orders/OwnerOrdersView.tsx` | Truyền props | Nối `pendingActionOrderId` từ hook `useOwnerOrderActions` sang `OrderDetailPanel` ở cả giao diện Desktop và Mobile Drawer. |

### 2.3. Stylesheet & Micro-Animations (`src/app/globals.css`)
- Bổ sung `@keyframes kdsTicketIn` và `.animate-kds-ticket-in`: hiệu ứng trượt nhẹ 220ms mượt mà khi có ticket mới.
- Bổ sung `.kds-scrollbar` tông tối tương phản cao cho màn hình TV.
- Tôn trọng thuộc tính hệ thống `@media (prefers-reduced-motion: reduce)`: triệt tiêu toàn bộ chuyển động nếu người dùng bật giảm animation.

### 2.4. Kiểm thử Tự động Frontend (`tests/ui/kitchen/`)
- `tests/ui/kitchen/kds-b01-kitchen-display.test.ts`: Bộ 13 bài kiểm thử chấp nhận (Acceptance Tests) cho toàn bộ kịch bản nghiệp vụ KDS B01.

---

## 3. Kiến trúc UI & Thiết kế TV Passive KDS

```
┌────────────────────────────────────────────────────────────────────────┐
│                        PHỞ VIỆT KDS B01 — HEADER                       │
│  [Logo] PHỞ VIỆT (KDS Bếp)  │  Đang làm: 3 đơn  •  19:45:02  │  [Trực tuyến] [Toàn màn hình]
├────────────────────────────────────────────────────────────────────────┤
│ (Banner cảnh báo nếu mất kết nối: Mất kết nối — dữ liệu có thể chưa cập nhật)
├────────────────────────────────────────────────────────────────────────┤
│ LƯỚI TICKET CHẾ BIẾN (Responsive 1-4 cột theo 1080p, 768p, Tablet, Mobile)
│ ┌──────────────────────┐ ┌──────────────────────┐ ┌──────────────────────┐
│ │ #001        [BÀN 01] │ │ #002       [MANG ĐI] │ │ #003        [BÀN 08] │
│ │ Bắt đầu: 11:00 (5p)  │ │ Bắt đầu: 11:05 (Vừa) │ │ Bắt đầu: 11:10 (Vừa) │
│ ├──────────────────────┤ ├──────────────────────┤ ├──────────────────────┤
│ │ [!] Khách ăn ít cay  │ │ [!] Đóng gói mang về │ │                      │
│ │                      │ │                      │ │                      │
│ │ [2×] Phở Bò Tái Lăn  │ │ [1×] Phở Gà Đùi      │ │ [3×] Phở Tái Nạm     │
│ │      (Tô Lớn)        │ │      (Đặc Biệt)      │ │                      │
│ │      + Trứng chần    │ │      + Quẩy giòn     │ │                      │
│ │      + Thịt tái thêm │ │      [!] Nước dùng   │ │                      │
│ │      [!] Không hành  │ │          trong       │ │                      │
│ │                      │ │                      │ │                      │
│ │ [2×] Trà đá          │ │                      │ │                      │
│ ├──────────────────────┤ ├──────────────────────┤ ├──────────────────────┤
│ │ Ngày: 2026-11-23     │ │ Ngày: 2026-11-23     │ │ Ngày: 2026-11-23     │
│ │ 4 phần món           │ │ 1 phần món           │ │ 3 phần món           │
│ └──────────────────────┘ └──────────────────────┘ └──────────────────────┘
└────────────────────────────────────────────────────────────────────────┘
```

### 3.1. Đảm bảo trải nghiệm Nhà bếp (Kitchen Ergonomics)
1. **Khoảng cách đọc 2–4 mét**:
   - Số phiếu in cực lớn: `text-3xl sm:text-4xl lg:text-5xl font-black`.
   - Số lượng món ăn (`2×`) được đóng trong khối vuông nổi bật viền xanh ngọc đậm `#059669` với chữ xanh lục `#34D399`.
   - Tên món rõ ràng, không viết tắt, kích thước `text-lg sm:text-xl font-bold`.
   - Ghi chú riêng của khách/nhân viên được đóng hộp nền hổ phách đậm `#451A03`, viền `#F59E0B`, chữ vàng `#FEF08A` kèm icon cảnh báo để đầu bếp không bỏ sót yêu cầu quan trọng.
2. **Chống burn-in & độ tương phản**:
   - Sử dụng nền tối dịu `#0F1412` và thẻ `#17201D` theo ngôn ngữ thiết kế tối giản, loại bỏ hoàn toàn viền neon lóa mắt hoặc gradient chói gắt.
   - Các đường viền mảnh 1–2px `#2C3B35` tạo ranh giới thẻ rõ ràng.
3. **Phân trang an toàn / Cuộn nội bộ**:
   - Thẻ có danh sách món dài được cấu hình cuộn nội bộ mượt mà (`max-h-[50vh] overflow-y-auto kds-scrollbar`), tuyệt đối không cắt cụt (truncate) món ăn.
4. **Không lộ thông tin nhạy cảm (Zero PII / Zero Payment Exposure)**:
   - Màn hình bếp hoàn toàn không hiển thị tên khách hàng, số điện thoại, số tiền tổng VND hay trạng thái thanh toán VietQR.
5. **Không có thao tác cảm ứng**:
   - Màn hình bếp hoàn toàn không có nút Claim / Ready / Complete / Cancel. Tránh mọi rủi ro nhân viên bếp vô tình chạm trúng màn hình trong lúc tay dính dầu mỡ hoặc nước.

---

## 4. Tích hợp Realtime & Phục hồi mạng

1. **Kết nối `useKitchenSnapshot`**:
   - Mount trực tiếp hook từ `src/features/kitchen/use-kitchen-snapshot.ts` do Codex xây dựng.
   - Subscribe Broadcast topic `kitchen:{storeId}` theo dõi sự kiện `invalidation`.
   - Nhận full-snapshot MVCC sau mỗi sự kiện thay đổi (`order.preparing`, `order.ready`, order cancelled from preparing).
2. **Deduplication & Không flicker**:
   - Backend snapshot đã deduplicate và sort theo thứ tự nhận việc (`claimedAt` ASC kèm tie-breakers `serviceDate`, `ticketNo`, `id`).
   - Frontend render thẻ theo đúng thứ tự mảng trả về, không đảo lại vị trí trên client.
3. **Cơ chế Stale Data & Offline**:
   - Khi mạng bị đứt (`navigator.onLine === false` hoặc WebSocket ngắt), hook chuyển trạng thái sang `mode: 'offline'` hoặc `isStale: true`.
   - `KitchenOfflineBanner` kích hoạt cảnh báo, trong khi toàn bộ danh sách đơn đang làm vẫn được giữ nguyên trên màn hình TV để bếp tiếp tục làm món.
   - Khi mạng phục hồi, `SnapshotController` tự động revalidate snapshot mới nhất và xóa bỏ banner cảnh báo.

---

## 5. Xác thực Thiết bị KDS (`KitchenDeviceLogin`)

- Nếu thiết bị TV mở lần đầu hoặc cookie `pv-kitchen-auth` hết hạn, component hiển thị form đăng nhập gọn gàng dành riêng cho thiết bị hiển thị bếp.
- Khi nhập Email & Password thiết bị (được cấp trong bảng `public.kds_devices`), gửi `POST /api/kitchen/auth`.
- Sau khi xác thực thành công, cookie HttpOnly `pv-kitchen-auth` được lưu trên trình duyệt và tự động nạp snapshot, đưa TV vào trạng thái hiển thị trực tiếp.

---

## 6. Tuân thủ Ranh giới Phối hợp (File Ownership)

- **Không can thiệp Backend Codex**: Không sửa đổi migrations, database schemas, RPC functions (`kds_b01_execute`), RLS policies, logic thanh toán, hoặc thuật toán FIFO queue.
- **Tập trung sở hữu Frontend**: Toàn bộ routes, components, styles và frontend tests được tổ chức độc lập, tương thích 100% với contract của Codex.
