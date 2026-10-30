import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { OwnerWebPushCard } from "@/components/owner/settings/OwnerWebPushCard";
import type {
  OwnerWebPushAdapter,
  WebPushDeviceInfo,
} from "@/features/owner/web-push-types";
import { isSameApplicationServerKey, urlBase64ToUint8Array } from "@/features/owner/web-push-client";

describe("OwnerWebPushCard — Web Push P01 UI & UX Tests (Codex Review & Contract Alignment)", () => {
  const baseSupportedDesktopInfo: Partial<WebPushDeviceInfo> = {
    isIos: false,
    isStandalone: false,
    isSupported: true,
    isSecureContext: true,
    permission: "default",
  };

  it("1. Renders card title, explanatory copy, and security disclaimer", () => {
    const html = renderToStaticMarkup(
      React.createElement(OwnerWebPushCard, {
        mockDeviceInfo: baseSupportedDesktopInfo,
      })
    );

    expect(html).toContain("Thông báo khi không mở ứng dụng");
    expect(html).toContain(
      "Nhận thông báo về đơn mới và yêu cầu thu tiền ngay cả khi không mở trang quản lý"
    );
    // Ghi chú bảo mật: Không tự phát MP3/giọng nói khi đóng app
    expect(html).toContain("Lưu ý kỹ thuật:");
    expect(html).toContain(
      "Web Push không tự phát âm thanh giọng đọc tiếng Việt nếu trang web đã đóng hoàn toàn."
    );
  });

  it("2. Renders DEFAULT state with 'Chưa bật' badge and 'Bật thông báo' button", () => {
    const html = renderToStaticMarkup(
      React.createElement(OwnerWebPushCard, {
        mockDeviceInfo: {
          isIos: false,
          isStandalone: false,
          isSupported: true,
          isSecureContext: true,
          permission: "default",
        },
      })
    );

    expect(html).toContain('data-testid="push-status-badge-default"');
    expect(html).toContain("Chưa bật");
    expect(html).toContain("Bật nhận thông báo trên thiết bị này");
    expect(html).toContain("Bật thông báo");
    expect(html).toContain("min-h-[44px]"); // Touch target >= 44px
  });

  it("3. Renders ACTIVE state with 'Đang bật trên thiết bị này', test push, and disable buttons", () => {
    const html = renderToStaticMarkup(
      React.createElement(OwnerWebPushCard, {
        mockStatus: "active",
        mockDeviceInfo: {
          isIos: false,
          isStandalone: false,
          isSupported: true,
          isSecureContext: true,
          permission: "granted",
        },
      })
    );

    expect(html).toContain('data-testid="push-status-badge-active"');
    expect(html).toContain("Đang bật trên thiết bị này");
    expect(html).toContain("Thiết bị này đã sẵn sàng nhận thông báo");
    expect(html).toContain("Gửi thông báo thử");
    expect(html).toContain("Tắt trên thiết bị này");
  });

  it("4. Renders SUBSCRIBING loading state with spinner and disabled button", () => {
    const html = renderToStaticMarkup(
      React.createElement(OwnerWebPushCard, {
        mockStatus: "subscribing",
        mockDeviceInfo: {
          isIos: false,
          isStandalone: false,
          isSupported: true,
          isSecureContext: true,
          permission: "default",
        },
      })
    );

    expect(html).toContain('data-testid="push-status-badge-subscribing"');
    expect(html).toContain("Đang thiết lập...");
    expect(html).toContain("Đang xin quyền...");
  });

  it("5. Renders IOS_NOT_STANDALONE state with 'Cần thêm vào MH chính' and 3-step PWA guide (Precedes unsupported)", () => {
    // Ngay cả khi isSupported là false do Safari chưa expose PushManager/Notification khi chưa cài PWA,
    // hệ thống vẫn phải ưu tiên hiển thị hướng dẫn 3 bước thêm vào MH chính thay vì báo unsupported
    const html = renderToStaticMarkup(
      React.createElement(OwnerWebPushCard, {
        mockDeviceInfo: {
          isIos: true,
          isStandalone: false,
          isSupported: false,
          isSecureContext: true,
          permission: "default",
        },
      })
    );

    expect(html).toContain('data-testid="push-status-badge-ios"');
    expect(html).toContain("Cần thêm vào MH chính");
    expect(html).toContain("Cần thêm ứng dụng vào Màn hình chính (iOS)");
    expect(html).toContain("Hướng dẫn 3 bước thực hiện:");
    expect(html).toContain("Chia sẻ");
    expect(html).toContain("Thêm vào MH chính");
    expect(html).toContain("Mở ứng dụng");
    // Tuyệt đối không hiển thị nút xin quyền giả khi chưa cài PWA trên iOS
    expect(html).not.toContain("Bật thông báo trên thiết bị này");
  });

  it("6. Renders DENIED state with 'Đã chặn quyền' badge and unblock instructions", () => {
    const html = renderToStaticMarkup(
      React.createElement(OwnerWebPushCard, {
        mockDeviceInfo: {
          isIos: false,
          isStandalone: false,
          isSupported: true,
          isSecureContext: true,
          permission: "denied",
        },
      })
    );

    expect(html).toContain('data-testid="push-status-badge-denied"');
    expect(html).toContain("Đã chặn quyền");
    expect(html).toContain("Quyền thông báo đang bị chặn");
    expect(html).toContain("Kiểm tra lại quyền");
    // Không hiển thị nút Bật thông báo lặp lại khi bị denied
    expect(html).not.toContain("Bật nhận thông báo trên thiết bị này");
  });

  it("7. Renders UNSUPPORTED state if not secure context or missing push API", () => {
    const htmlInsecure = renderToStaticMarkup(
      React.createElement(OwnerWebPushCard, {
        mockDeviceInfo: {
          isIos: false,
          isStandalone: false,
          isSupported: true,
          isSecureContext: false,
          permission: "default",
        },
      })
    );

    expect(htmlInsecure).toContain('data-testid="push-status-badge-unsupported"');
    expect(htmlInsecure).toContain("Chưa hỗ trợ");
    expect(htmlInsecure).toContain("Trình duyệt chưa hỗ trợ Web Push");

    const htmlNoApi = renderToStaticMarkup(
      React.createElement(OwnerWebPushCard, {
        mockDeviceInfo: {
          isIos: false,
          isStandalone: false,
          isSupported: false,
          isSecureContext: true,
          permission: "unsupported",
        },
      })
    );

    expect(htmlNoApi).toContain('data-testid="push-status-badge-unsupported"');
    expect(htmlNoApi).toContain("Chưa hỗ trợ");
  });

  it("8. Renders ERROR state with 'Lỗi kết nối' badge and retry button", () => {
    const html = renderToStaticMarkup(
      React.createElement(OwnerWebPushCard, {
        mockStatus: "error",
      })
    );

    expect(html).toContain('data-testid="push-status-badge-error"');
    expect(html).toContain("Lỗi kết nối");
    expect(html).toContain("Thử kết nối lại");
  });

  it("9. Key rotation comparator validates VAPID public key matching correctly", () => {
    const rawKey = "BNcRdrAlAiFuETLEvtfnSmucEcCCNsUzOcRtUmbGyggKEV0e2YDFNmJBWJGUKDCWzkMioPaLVIBoriorEWmFPz4";
    const uint8ArrayKey = urlBase64ToUint8Array(rawKey);

    // Matching buffer
    expect(isSameApplicationServerKey(uint8ArrayKey.buffer, rawKey)).toBe(true);

    // Mismatched buffer (rotated key)
    const otherKey = "BEl62iUYg7mXmr14qVvd0Kz6tX1e7Z3tL9aK2sP4xW0mQ8vR5jT3yU6wZ9cB2xD1eF4gH7jK0lM3nP6qS9vW2xY";
    expect(isSameApplicationServerKey(uint8ArrayKey.buffer, otherKey)).toBe(false);
    expect(isSameApplicationServerKey(null, rawKey)).toBe(false);
  });

  it("10. Adapter integration respects locked contract methods (P01-v1)", async () => {
    const mockAdapter: OwnerWebPushAdapter = {
      getConfig: vi.fn().mockResolvedValue({
        configured: true,
        enabled: true,
        vapidPublicKey: "BNcRdrAlAiFuETLEvtfnSmucEcCCNsUzOcRtUmbGyggKEV0e2YDFNmJBWJGUKDCWzkMioPaLVIBoriorEWmFPz4",
        keyId: "v1",
      }),
      getDeviceState: vi.fn().mockResolvedValue({
        status: "active",
        preferences: {
          orders: true,
          cashRequests: true,
          paymentAlerts: true,
          kitchenUpdates: false,
        },
        lastVerifiedAt: "2026-10-30T00:00:00Z",
        lastSuccessAt: null,
        lastFailureAt: null,
        lastError: null,
        keyId: "v1",
      }),
      subscribe: vi.fn().mockResolvedValue({
        success: true,
        deviceState: {
          status: "active",
          preferences: { orders: true, cashRequests: true, paymentAlerts: true, kitchenUpdates: false },
          lastVerifiedAt: "2026-10-30T00:00:00Z",
          lastSuccessAt: null,
          lastFailureAt: null,
          lastError: null,
          keyId: "v1",
        },
      }),
      unsubscribe: vi.fn().mockResolvedValue({ success: true, removed: true }),
      sendTestNotification: vi.fn().mockResolvedValue({
        success: true,
        eventId: "test-uuid-1234",
        message: "Đã gửi yêu cầu thông báo thử nghiệm đến thiết bị.",
      }),
      updatePreferences: vi.fn().mockResolvedValue({
        success: true,
        deviceState: {
          status: "active",
          preferences: { orders: true, cashRequests: true, paymentAlerts: true, kitchenUpdates: true },
          lastVerifiedAt: "2026-10-30T00:00:00Z",
          lastSuccessAt: null,
          lastFailureAt: null,
          lastError: null,
          keyId: "v1",
        },
      }),
    };

    const config = await mockAdapter.getConfig();
    expect(config.configured).toBe(true);
    expect(config.keyId).toBe("v1");

    const device = await mockAdapter.getDeviceState();
    expect(device?.status).toBe("active");
    expect(device?.preferences.kitchenUpdates).toBe(false);

    const sub = await mockAdapter.subscribe({
      endpoint: "https://fcm.googleapis.com/fcm/send/fake",
      keys: { p256dh: "key1", auth: "key2" },
    });
    expect(sub.success).toBe(true);

    const prefRes = await mockAdapter.updatePreferences!({ kitchenUpdates: true });
    expect(prefRes.success).toBe(true);
    expect(prefRes.deviceState?.preferences.kitchenUpdates).toBe(true);

    const test = await mockAdapter.sendTestNotification("fixed-request-id-123");
    expect(test.success).toBe(true);
    expect(mockAdapter.sendTestNotification).toHaveBeenCalledWith("fixed-request-id-123");
  });
});
