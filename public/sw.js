/* Phở Việt Web Push P01-v1. Infrastructure only; no fetch/cache/audio handler. */
const REVISION = "P01-v1";
const TARGET = "/dashboard?tab=orders";
const COPY = {
  dine_in_order: [
    "Phở Việt · Đơn Tại bàn mới",
    "Có lượt gọi món mới cần xử lý trong bảng điều khiển.",
  ],
  takeaway_paid: [
    "Phở Việt · Đơn Mang đi mới",
    "Có đơn Mang đi đã xác nhận thanh toán cần xử lý.",
  ],
  cash_requested: [
    "Phở Việt · Chờ thu tiền",
    "Có đơn Mang đi chờ thu tiền mặt tại quầy.",
  ],
  payment_review: [
    "Phở Việt · Cần kiểm tra thanh toán",
    "Có thanh toán cần kiểm tra trong bảng điều khiển.",
  ],
  kitchen_ready: [
    "Phở Việt · Đơn đã sẵn sàng",
    "Có cập nhật đơn sẵn sàng trong bảng điều khiển.",
  ],
  test: [
    "Phở Việt · Thông báo thử",
    "Thiết bị đã nhận được thông báo thử từ Phở Việt.",
  ],
};
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("push", (event) => {
  let value;
  try {
    value = event.data?.json();
  } catch {
    /* Always show a safe visible fallback. */
  }
  const valid =
    value &&
    value.v === 1 &&
    typeof value.eventId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value.eventId,
    ) &&
    Object.hasOwn(COPY, value.type);
  const eventId = valid ? value.eventId : "fallback";
  const notificationType = valid ? value.type : "fallback";
  const [title, body] = valid
    ? COPY[value.type]
    : ["Phở Việt", "Mở bảng điều khiển để kiểm tra cập nhật mới."];
  const tag = `phoviet:${eventId}`;
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body,
        tag,
        renotify: false,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        data: { eventId, url: TARGET, revision: REVISION },
      }),
      self.clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then((clients) => {
          for (const client of clients)
            if (
              new URL(client.url).origin === self.location.origin &&
              new URL(client.url).pathname === "/dashboard"
            ) {
              client.postMessage({
                type: "PHOVIET_PUSH",
                eventId,
                notificationType,
                tag,
              });
            }
        })
        .catch(() => {}),
    ]),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Never navigate using a payload-supplied target or notification data URL.
  const target = new URL(TARGET, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of clients) {
        const url = new URL(client.url);
        if (
          url.origin === self.location.origin &&
          url.pathname === "/dashboard"
        ) {
          try {
            await client.navigate(target);
            return await client.focus();
          } catch {
            /* Closed window; try another. */
          }
        }
      }
      return self.clients.openWindow(target);
    })(),
  );
});
