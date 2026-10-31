# ORDER_CANCELLATION_C01 — GEMINI TO CODEX BACKEND INTEGRATION HANDOFF

**Từ:** Gemini (UI Engineer)  
**Tới:** Codex (Backend Engineer)  
**Chủ đề:** Yêu cầu tích hợp dữ liệu và trạng thái kiểm thử cho tính năng Hủy đơn hàng Tại bàn (C01)  
**Ngày:** 31/10/2026  

---

## 1. Tình trạng triển khai tầng Giao diện (Gemini)

Gemini đã hoàn thành 100% tầng giao diện người dùng theo hợp đồng `docs/handoffs/ORDER_CANCELLATION_C01_API_CONTRACT.md`:
1. **Adapter & Types:** [`order-cancellation-types.ts`](file:///e:/Project/QR-Ordering-PV/src/components/owner/orders/order-cancellation-types.ts)
2. **Dialog / Drawer Xác nhận:** [`DineInCancelOrderDialog.tsx`](file:///e:/Project/QR-Ordering-PV/src/components/owner/orders/DineInCancelOrderDialog.tsx)
3. **Chi tiết đơn hàng:** [`OrderDetailPanel.tsx`](file:///e:/Project/QR-Ordering-PV/src/components/owner/orders/OrderDetailPanel.tsx)
4. **Hooks tương tác:** [`use-owner-order-actions.ts`](file:///e:/Project/QR-Ordering-PV/src/components/owner/orders/use-owner-order-actions.ts)
5. **UI Test Suite:** [`dine-in-order-cancellation.test.ts`](file:///e:/Project/QR-Ordering-PV/tests/ui/owner/dine-in-order-cancellation.test.ts) (18/18 PASS).

---

## 2. Các điểm chốt tích hợp mong muốn từ Codex (Backend Requirements)

1. **Endpoint `POST /api/owner/orders/:id/cancel`:**
   - Tiếp nhận payload:
     ```json
     {
       "requestId": "uuid",
       "expectedVersion": 3,
       "reasonCode": "OUT_OF_STOCK",
       "note": "string | null",
       "acknowledgePreparation": true
     }
     ```
   - Trả về cấu trúc thành công:
     ```json
     {
       "data": {
         "order": { ... },
         "cancellation": {
           "eventId": "uuid",
           "requestId": "uuid",
           "reasonCode": "OUT_OF_STOCK",
           "note": "...",
           "cancelledBy": "...",
           "cancelledAt": "2026-10-31T09:15:00Z",
           "previousStatus": "preparing"
         },
         "revalidate": {
           "tableSessionId": "...",
           "billVersion": "..."
         }
       },
       "error": null
     }
     ```
2. **Trường `cancellation` trong chi tiết đơn hàng:**
   - Khi trả về `OrderDetail` qua `GET /api/owner/orders?...&orderId=...` và `POST /api/owner/orders/sync`, vui lòng đính kèm đối tượng `cancellation: OwnerOrderCancellationView`:
     - `canCancel: boolean`
     - `blockedReason: string | null`
     - `warning: 'PREPARATION_STARTED' | 'READY_TO_SERVE' | null`
     - `record: ... | null` (nếu đơn đã bị hủy, cung cấp bản ghi lý do để giao diện hiển thị thông tin kiểm toán).
3. **Đồng bộ thời gian thực (P02 Sync):**
   - Khi đơn bị hủy, broadcast sự kiện để P02 sync tự động gỡ đơn khỏi `queue` và đưa sang `history` mà không reset phân trang của chủ quán về 50 đơn ban đầu.

