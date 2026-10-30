import type { PushEventType, PushPayload } from "@/types/contracts/push";

export const PUSH_COPY: Record<PushEventType, readonly [string, string]> = {
  dine_in_order: ["Phở Việt · Đơn Tại bàn mới", "Có lượt gọi món mới cần xử lý trong bảng điều khiển."],
  takeaway_paid: ["Phở Việt · Đơn Mang đi mới", "Có đơn Mang đi đã xác nhận thanh toán cần xử lý."],
  cash_requested: ["Phở Việt · Chờ thu tiền", "Có đơn Mang đi chờ thu tiền mặt tại quầy."],
  payment_review: ["Phở Việt · Cần kiểm tra thanh toán", "Có thanh toán cần kiểm tra trong bảng điều khiển."],
  kitchen_ready: ["Phở Việt · Đơn đã sẵn sàng", "Có cập nhật đơn sẵn sàng trong bảng điều khiển."],
  test: ["Phở Việt · Thông báo thử", "Thiết bị đã nhận được thông báo thử từ Phở Việt."],
};
export function pushPayload(eventId: string, type: PushEventType, timestamp: string): PushPayload {
  return { v: 1, eventId, type, title: PUSH_COPY[type][0], body: PUSH_COPY[type][1], tag: `phoviet:${eventId}`, url: "/dashboard?tab=orders", timestamp };
}
