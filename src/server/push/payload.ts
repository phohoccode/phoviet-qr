import type { PushEventType, PushPayload } from "@/types/contracts/push";

const DEFAULT_PUSH_STORE_NAME = "Quán của bạn";

const PUSH_EVENT_SUFFIX: Record<PushEventType, string> = {
  dine_in_order: "Đơn Tại bàn mới",
  takeaway_paid: "Đơn Mang đi mới",
  cash_requested: "Chờ thu tiền",
  payment_review: "Cần kiểm tra thanh toán",
  kitchen_ready: "Đơn đã sẵn sàng",
  test: "Thông báo thử",
};

const PUSH_EVENT_BODY: Record<PushEventType, (storeLabel: string) => string> = {
  dine_in_order: () => "Có đơn gọi món mới cần xử lý.",
  takeaway_paid: () => "Có đơn Mang đi đã thanh toán cần làm.",
  cash_requested: () => "Có đơn Mang đi chờ thu tiền mặt tại quầy.",
  payment_review: () => "Có thanh toán cần kiểm tra lại.",
  kitchen_ready: () => "Có đơn đã sẵn sàng giao cho khách.",
  test: (storeLabel) => `Thiết bị đã nhận được thông báo thử từ ${storeLabel}.`,
};

export const PUSH_COPY: Record<PushEventType, readonly [string, string]> = {
  dine_in_order: [
    `${DEFAULT_PUSH_STORE_NAME} · ${PUSH_EVENT_SUFFIX.dine_in_order}`,
    PUSH_EVENT_BODY.dine_in_order(DEFAULT_PUSH_STORE_NAME),
  ],
  takeaway_paid: [
    `${DEFAULT_PUSH_STORE_NAME} · ${PUSH_EVENT_SUFFIX.takeaway_paid}`,
    PUSH_EVENT_BODY.takeaway_paid(DEFAULT_PUSH_STORE_NAME),
  ],
  cash_requested: [
    `${DEFAULT_PUSH_STORE_NAME} · ${PUSH_EVENT_SUFFIX.cash_requested}`,
    PUSH_EVENT_BODY.cash_requested(DEFAULT_PUSH_STORE_NAME),
  ],
  payment_review: [
    `${DEFAULT_PUSH_STORE_NAME} · ${PUSH_EVENT_SUFFIX.payment_review}`,
    PUSH_EVENT_BODY.payment_review(DEFAULT_PUSH_STORE_NAME),
  ],
  kitchen_ready: [
    `${DEFAULT_PUSH_STORE_NAME} · ${PUSH_EVENT_SUFFIX.kitchen_ready}`,
    PUSH_EVENT_BODY.kitchen_ready(DEFAULT_PUSH_STORE_NAME),
  ],
  test: [
    `${DEFAULT_PUSH_STORE_NAME} · ${PUSH_EVENT_SUFFIX.test}`,
    PUSH_EVENT_BODY.test(DEFAULT_PUSH_STORE_NAME),
  ],
};

export function pushPayload(
  eventId: string,
  type: PushEventType,
  timestamp: string,
  storeName?: string | null,
): PushPayload {
  const label = storeName?.trim() || DEFAULT_PUSH_STORE_NAME;
  return {
    v: 1,
    eventId,
    type,
    title: `${label} · ${PUSH_EVENT_SUFFIX[type]}`,
    body: PUSH_EVENT_BODY[type](label),
    tag: `phoviet:${eventId}`,
    url: "/dashboard?tab=orders",
    timestamp,
  };
}
