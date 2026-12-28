/**
 * Web Push Client Adapter & Device Detection
 * Phở Việt QR Ordering — Web Push P01 (Locked Contract P01-v1)
 *
 * Tách biệt hoàn toàn giữa tầng UI/Hooks và API endpoints của Codex.
 * Kết nối chính xác với hợp đồng WEB_PUSH_P01_API_CONTRACT.md từ Codex.
 */

import type {
  OwnerWebPushAdapter,
  PushDeviceState,
  PushPreferences,
  WebPushConfig,
  WebPushDeviceInfo,
  WebPushSubscriptionResult,
  WebPushTestResult,
  WebPushUnsubscribeResult,
} from './web-push-types';

/**
 * Chuyển đổi VAPID public key định dạng Base64 URL sang Uint8Array
 * theo chuẩn W3C Push API specification.
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * So sánh applicationServerKey trong PushSubscription với VAPID public key cấu hình
 * phục vụ đối soát VAPID key rotation.
 */
export function isSameApplicationServerKey(
  buffer: ArrayBuffer | null | undefined,
  expectedKeyBase64: string
): boolean {
  if (!buffer) return false;
  try {
    const currentKey = new Uint8Array(buffer);
    const expectedKey = urlBase64ToUint8Array(expectedKeyBase64);
    if (currentKey.length !== expectedKey.length) return false;
    for (let i = 0; i < currentKey.length; i++) {
      if (currentKey[i] !== expectedKey[i]) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Nhận diện thiết bị iOS / iPadOS
 */
export function isIosEnvironment(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent || '';
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  // iPadOS 13+ báo userAgent là Macintosh nhưng có touch points
  const isIpadOs =
    /Macintosh/i.test(ua) &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1;

  return isIos || isIpadOs;
}

/**
 * Nhận diện ứng dụng đang chạy ở chế độ Standalone (PWA / Home Screen)
 */
export function isStandaloneEnvironment(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  // iOS Safari navigator.standalone
  const nav = window.navigator as { standalone?: boolean };
  if (nav.standalone === true) {
    return true;
  }
  // Tiêu chuẩn web display-mode
  if (window.matchMedia) {
    if (window.matchMedia('(display-mode: standalone)').matches) {
      return true;
    }
    if (window.matchMedia('(display-mode: fullscreen)').matches) {
      return true;
    }
    if (window.matchMedia('(display-mode: minimal-ui)').matches) {
      return true;
    }
  }
  return false;
}

/**
 * Tổng hợp thông tin khả năng hỗ trợ Web Push của môi trường hiện tại.
 * Yêu cầu nghiêm ngặt window.isSecureContext theo W3C specs.
 */
export function detectDeviceInfo(): WebPushDeviceInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isIos: false,
      isStandalone: false,
      isSupported: false,
      isSecureContext: false,
      permission: 'unsupported',
    };
  }

  const isSecureContext = Boolean(window.isSecureContext);
  const isIos = isIosEnvironment();
  const isStandalone = isStandaloneEnvironment();

  const hasServiceWorker = 'serviceWorker' in navigator;
  const hasPushManager = 'PushManager' in window;
  const hasNotification = 'Notification' in window;

  const isSupported = isSecureContext && hasServiceWorker && hasPushManager && hasNotification;

  let permission: NotificationPermission | 'unsupported' = 'unsupported';
  if (hasNotification) {
    permission = Notification.permission;
  }

  return {
    isIos,
    isStandalone,
    isSupported,
    isSecureContext,
    permission,
  };
}

/**
 * Tạo UUID an toàn cho requestId
 */
export function generateRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Default HTTP Client Adapter — Giao tiếp trực tiếp với routes P01-v1 do Codex triển khai.
 */
export const defaultOwnerWebPushAdapter: OwnerWebPushAdapter = {
  async getConfig(signal?: AbortSignal): Promise<WebPushConfig> {
    try {
      const res = await fetch('/api/owner/push/config', {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        credentials: 'include',
        signal,
      });

      if (res.status === 404 || res.status === 501) {
        return {
          configured: false,
          isBlockedNotice:
            'Tính năng thông báo chưa sẵn sàng trên hệ thống. Vui lòng thử lại sau.',
        };
      }

      const payload = (await res.json().catch(() => null)) as {
        error?: { message?: string };
        data?: {
          publicKey?: string;
          enabled?: boolean;
          keyId?: string;
          configurationMessage?: string;
        };
      } | null;
      if (!res.ok || payload?.error) {
        return {
          configured: false,
          isBlockedNotice:
            payload?.error?.message ||
            'Hệ thống chưa thể hoàn tất cài đặt thông báo. Vui lòng thử lại sau.',
        };
      }

      const data = payload?.data;
      return {
        configured: Boolean(data?.publicKey),
        enabled: data?.enabled,
        vapidPublicKey: data?.publicKey || undefined,
        keyId: data?.keyId,
        isBlockedNotice: !data?.enabled && typeof data?.configurationMessage === 'string'
          ? data.configurationMessage : undefined,
      };
    } catch {
      return {
        configured: false,
        isBlockedNotice:
          'Không thể kiểm tra cài đặt thông báo. Vui lòng kiểm tra mạng hoặc thử lại.',
      };
    }
  },

  async getDeviceState(signal?: AbortSignal): Promise<PushDeviceState | null> {
    try {
      const res = await fetch('/api/owner/push/subscriptions/me', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        credentials: 'include',
        signal,
      });

      if (!res.ok) return null;
      const payload = (await res.json().catch(() => null)) as {
        data?: PushDeviceState | null;
      } | null;
      return payload?.data || null;
    } catch {
      return null;
    }
  },

  async subscribe(
    subscription: PushSubscriptionJSON,
    signal?: AbortSignal
  ): Promise<WebPushSubscriptionResult> {
    try {
      if (!subscription.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
        return {
          success: false,
          message: 'Thông tin đăng ký thông báo từ trình duyệt không hợp lệ.',
        };
      }

      // Format payload khớp hợp đồng P01-v1
      const payload = {
        subscription: {
          endpoint: subscription.endpoint,
          expirationTime: subscription.expirationTime ?? null,
          keys: {
            p256dh: subscription.keys.p256dh,
            auth: subscription.keys.auth,
          },
        },
      };

      const res = await fetch('/api/owner/push/subscriptions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(payload),
        signal,
      });

      const body = (await res.json().catch(() => null)) as {
        error?: { message?: string };
        data?: PushDeviceState;
      } | null;
      if (!res.ok || body?.error) {
        return {
          success: false,
          message:
            body?.error?.message ||
            'Không thể bật thông báo trên thiết bị.',
        };
      }

      return {
        success: true,
        deviceState: body?.data,
      };
    } catch (err: unknown) {
      return {
        success: false,
        message:
          err instanceof Error ? err.message : 'Lỗi kết nối khi đăng ký thông báo.',
      };
    }
  },

  async unsubscribe(
    _endpoint?: string,
    signal?: AbortSignal
  ): Promise<WebPushUnsubscribeResult> {
    try {
      const res = await fetch('/api/owner/push/subscriptions', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({}),
        signal,
      });

      const body = (await res.json().catch(() => null)) as {
        error?: { message?: string };
        data?: { removed?: boolean };
      } | null;
      if (!res.ok) {
        return {
          success: false,
          message: body?.error?.message || 'Không thể tắt thông báo trên thiết bị.',
        };
      }

      return {
        success: true,
        removed: body?.data?.removed ?? true,
      };
    } catch {
      return {
        success: false,
        message: 'Lỗi kết nối khi tắt thông báo trên thiết bị.',
      };
    }
  },

  async sendTestNotification(
    requestId?: string,
    signal?: AbortSignal
  ): Promise<WebPushTestResult> {
    try {
      const id = requestId || generateRequestId();
      const res = await fetch('/api/owner/push/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ requestId: id }),
        signal,
      });

      if (res.status === 429) {
        return {
          success: false,
          message:
            'Bạn đã gửi thử quá nhanh (tối đa 3 lần/phút). Vui lòng chờ 30 giây.',
        };
      }

      const body = (await res.json().catch(() => null)) as {
        error?: { message?: string };
        data?: { eventId?: string };
      } | null;
      if (!res.ok || body?.error) {
        return {
          success: false,
          message: body?.error?.message || 'Gửi thông báo thử nghiệm thất bại.',
        };
      }

      return {
        success: true,
        eventId: body?.data?.eventId,
        message: 'Đã gửi yêu cầu thông báo thử nghiệm đến thiết bị.',
      };
    } catch {
      return {
        success: false,
        message: 'Lỗi mạng khi gửi yêu cầu thông báo thử nghiệm.',
      };
    }
  },

  async updatePreferences(
    preferences: Partial<PushPreferences>,
    signal?: AbortSignal
  ): Promise<WebPushSubscriptionResult> {
    try {
      const res = await fetch('/api/owner/push/preferences', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(preferences),
        signal,
      });

      const body = (await res.json().catch(() => null)) as {
        error?: { message?: string };
        data?: PushDeviceState;
      } | null;
      if (!res.ok || body?.error) {
        return {
          success: false,
          message:
            body?.error?.message ||
            'Không thể cập nhật tùy chọn thông báo.',
        };
      }

      return {
        success: true,
        deviceState: body?.data,
      };
    } catch {
      return {
        success: false,
        message: 'Lỗi mạng khi cập nhật tùy chọn thông báo.',
      };
    }
  },
};
