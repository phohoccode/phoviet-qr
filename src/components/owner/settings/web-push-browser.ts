import type { WebPushConfig, WebPushDeviceInfo, WebPushStatus } from "@/features/owner/web-push-types";

export const DISABLE_INTENT_KEY = "pv_owner_push_disable_intent_v1";
export const VERIFY_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const VERIFY_RETRY_MS = 5 * 60 * 1000;
export const CONFIG_MAX_AGE_MS = 60 * 1000;

export type DisableIntent = "pending" | "disabled" | null;

export function readDisableIntent(): DisableIntent | "unavailable" {
  try {
    const value = window.localStorage.getItem(DISABLE_INTENT_KEY);
    return value === "pending" || value === "disabled" ? value : null;
  } catch {
    return "unavailable";
  }
}

export function writeDisableIntent(intent: DisableIntent): boolean {
  try {
    if (intent) window.localStorage.setItem(DISABLE_INTENT_KEY, intent);
    else window.localStorage.removeItem(DISABLE_INTENT_KEY);
    return true;
  } catch {
    return false;
  }
}

export function initialStatus(
  info: WebPushDeviceInfo,
  mockStatus?: WebPushStatus,
  hasMockInfo = false,
): WebPushStatus {
  if (mockStatus) return mockStatus;
  if (info.isIos && !info.isStandalone) return "ios_not_standalone";
  if (typeof window === "undefined" && !hasMockInfo) return "default";
  if (!info.isSecureContext || !info.isSupported) return "unsupported";
  return info.permission === "denied" ? "denied" : "default";
}

export async function browserSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return registration?.pushManager
    ? registration.pushManager.getSubscription()
    : null;
}

export async function unsubscribeBrowser(): Promise<void> {
  const subscription = await browserSubscription();
  if (!subscription) return;
  await subscription.unsubscribe();
  if (await browserSubscription()) {
    throw Error("Trình duyệt chưa hủy đăng ký thông báo. Vui lòng thử lại.");
  }
}

export function enabledConfig(
  config: WebPushConfig | null,
): config is WebPushConfig & { vapidPublicKey: string } {
  return !!config?.configured && config.enabled !== false && !!config.vapidPublicKey;
}
