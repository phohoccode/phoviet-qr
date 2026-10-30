"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import type {
  OwnerWebPushAdapter,
  PushPreferences,
  WebPushConfig,
  WebPushDeviceInfo,
  WebPushStatus,
} from "@/features/owner/web-push-types";
import {
  defaultOwnerWebPushAdapter,
  detectDeviceInfo,
  generateRequestId,
  isSameApplicationServerKey,
  urlBase64ToUint8Array,
} from "@/features/owner/web-push-client";

export interface UseOwnerWebPushOptions {
  adapter?: OwnerWebPushAdapter;
  mockDeviceInfo?: Partial<WebPushDeviceInfo>;
  mockStatus?: WebPushStatus;
}
export interface UseOwnerWebPushReturn {
  status: WebPushStatus;
  deviceInfo: WebPushDeviceInfo;
  preferences: PushPreferences | null;
  isLoading: boolean;
  isTesting: boolean;
  errorMessage: string | null;
  successMessage: string | null;
  enablePush: () => Promise<void>;
  disablePush: () => Promise<void>;
  sendTestPush: () => Promise<void>;
  updatePreferences: (patch: Partial<PushPreferences>) => Promise<void>;
  resyncStatus: () => Promise<void>;
  clearMessages: () => void;
}

const DISABLE_INTENT_KEY = "pv_owner_push_disable_intent_v1";
const VERIFY_INTERVAL_MS = 24 * 60 * 60 * 1000;
const VERIFY_RETRY_MS = 5 * 60 * 1000;
const CONFIG_MAX_AGE_MS = 60 * 1000;
type DisableIntent = "pending" | "disabled" | null;
function readDisableIntent(): DisableIntent | "unavailable" {
  try {
    const value = window.localStorage.getItem(DISABLE_INTENT_KEY);
    return value === "pending" || value === "disabled" ? value : null;
  } catch {
    return "unavailable";
  }
}
function writeDisableIntent(intent: DisableIntent) {
  try {
    if (intent) window.localStorage.setItem(DISABLE_INTENT_KEY, intent);
    else window.localStorage.removeItem(DISABLE_INTENT_KEY);
    return true;
  } catch {
    return false;
  }
}
function initialStatus(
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
async function browserSubscription() {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return registration?.pushManager
    ? registration.pushManager.getSubscription()
    : null;
}
async function unsubscribeBrowser() {
  const subscription = await browserSubscription();
  if (!subscription) return;
  await subscription.unsubscribe();
  if (await browserSubscription())
    throw Error("Trình duyệt chưa hủy đăng ký thông báo. Vui lòng thử lại.");
}
function enabledConfig(
  config: WebPushConfig | null,
): config is WebPushConfig & { vapidPublicKey: string } {
  return (
    !!config?.configured && config.enabled !== false && !!config.vapidPublicKey
  );
}

export function useOwnerWebPush(
  options: UseOwnerWebPushOptions = {},
): UseOwnerWebPushReturn {
  const adapter = options.adapter || defaultOwnerWebPushAdapter;
  const [deviceInfo, setDeviceInfo] = useState<WebPushDeviceInfo>(() => ({
    ...detectDeviceInfo(),
    ...options.mockDeviceInfo,
  }));
  const [status, setStatus] = useState<WebPushStatus>(() =>
    initialStatus(
      { ...detectDeviceInfo(), ...options.mockDeviceInfo },
      options.mockStatus,
      !!options.mockDeviceInfo,
    ),
  );
  const [preferences, setPreferences] = useState<PushPreferences | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [configReady, setConfigReady] = useState(
    Boolean(options.mockStatus || options.mockDeviceInfo),
  );
  const [isTesting, setIsTesting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const activeSubscriptionRef = useRef<PushSubscription | null>(null);
  const disabledRef = useRef(false);
  const configRef = useRef<{ value: WebPushConfig; at: number } | null>(null);
  const syncRef = useRef<Promise<void> | null>(null);
  const syncEpochRef = useRef(0);
  const mutationRef = useRef(false);
  const testInFlightRef = useRef(false);
  const testRequestIdRef = useRef<string | null>(null);
  const verifyAttemptRef = useRef(0);
  const disableAttemptRef = useRef(0);
  const epochRef = useRef(0);
  const mountedRef = useRef(true);

  const clearMessages = useCallback(() => {
    setErrorMessage(null);
    setSuccessMessage(null);
  }, []);
  const invalidateWork = useCallback(() => {
    epochRef.current += 1;
  }, []);
  const loadConfig = useCallback(async () => {
    try {
      const config = await adapter.getConfig();
      configRef.current = { value: config, at: Date.now() };
      return config;
    } finally {
      if (mountedRef.current) setConfigReady(true);
    }
  }, [adapter]);

  const resyncStatus = useCallback(async () => {
    if (typeof window === "undefined" || mutationRef.current) return;
    while (syncRef.current) {
      if (syncEpochRef.current === epochRef.current) return syncRef.current;
      await syncRef.current;
      if (!mountedRef.current || mutationRef.current) return;
    }
    const epoch = epochRef.current;
    const current = () =>
      mountedRef.current && epochRef.current === epoch && !mutationRef.current;
    const run = async () => {
      const info = { ...detectDeviceInfo(), ...options.mockDeviceInfo };
      setDeviceInfo(info);
      if (info.isIos && !info.isStandalone) {
        activeSubscriptionRef.current = null;
        setStatus("ios_not_standalone");
        return;
      }
      if (!info.isSecureContext || !info.isSupported) {
        activeSubscriptionRef.current = null;
        setStatus("unsupported");
        return;
      }
      try {
        // Preload even before permission is granted so a later click can prompt
        // synchronously within Safari's transient user activation.
        const config = await loadConfig();
        if (!current()) return;
        const intent = readDisableIntent();
        const explicitlyDisabled =
          disabledRef.current || intent === "pending" || intent === "disabled";
        if (!explicitlyDisabled && info.permission === "denied") {
          activeSubscriptionRef.current = null;
          setStatus("denied");
          return;
        }
        if (!explicitlyDisabled && !enabledConfig(config)) {
          activeSubscriptionRef.current = null;
          setStatus("default");
          setErrorMessage(
            config.isBlockedNotice ||
              "Dịch vụ thông báo đang tạm tắt trên máy chủ.",
          );
          return;
        }
        // Null means GET failed/was ambiguous, never confirmed unregistered.
        const serverDevice = await adapter.getDeviceState().catch(() => null);
        if (!current()) return;
        let browserReadFailed = false;
        const subscription = await browserSubscription().catch((error) => {
          if (!explicitlyDisabled) throw error;
          browserReadFailed = true;
          return null;
        });
        if (!current()) return;
        if (explicitlyDisabled) {
          activeSubscriptionRef.current = null;
          disabledRef.current = true;
          if (
            intent === "pending" ||
            !serverDevice ||
            serverDevice.status === "active" ||
            browserReadFailed ||
            subscription
          ) {
            if (Date.now() - disableAttemptRef.current < VERIFY_RETRY_MS) {
              setStatus("error");
              setErrorMessage(
                "Đang chờ hoàn tất tắt thông báo. Vui lòng thử kết nối lại sau ít phút.",
              );
              return;
            }
            disableAttemptRef.current = Date.now();
            const removed = await adapter
              .unsubscribe()
              .catch(() => ({ success: false }));
            if (!current()) return;
            // Attempt browser removal independently even if the server is offline.
            let browserRemoved = true;
            try {
              await unsubscribeBrowser();
            } catch {
              browserRemoved = false;
            }
            if (!current()) return;
            if (!removed.success || !browserRemoved)
              throw Error(
                "Chưa thể hoàn tất tắt thông báo. Yêu cầu tắt đã được giữ lại để thử lại.",
              );
            writeDisableIntent("disabled");
          }
          setPreferences(null);
          setStatus(info.permission === "denied" ? "denied" : "default");
          setErrorMessage(null);
          return;
        }
        if (!serverDevice)
          throw Error(
            "Chưa thể xác minh đăng ký thông báo trên máy chủ. Vui lòng thử kết nối lại.",
          );
        if (!enabledConfig(config)) {
          activeSubscriptionRef.current = null;
          setStatus("default");
          setErrorMessage(
            config.isBlockedNotice ||
              "Dịch vụ thông báo đang tạm tắt trên máy chủ.",
          );
          return;
        }
        if (info.permission === "denied") {
          activeSubscriptionRef.current = null;
          setStatus("denied");
          return;
        }
        if (info.permission !== "granted" || !subscription) {
          activeSubscriptionRef.current = null;
          setStatus("default");
          setPreferences(null);
          setErrorMessage(null);
          return;
        }
        // Every automatic POST, including cookie loss/session reassociation,
        // must use the configured application server key.
        const keyMatches = isSameApplicationServerKey(
          subscription.options.applicationServerKey,
          config.vapidPublicKey,
        );
        const keyIdMatches =
          !config.keyId ||
          !serverDevice.keyId ||
          config.keyId === serverDevice.keyId;
        if (
          !keyMatches ||
          !keyIdMatches ||
          ["resubscribe_required", "expired", "revoked"].includes(
            serverDevice.status,
          )
        ) {
          activeSubscriptionRef.current = null;
          setStatus("default");
          setErrorMessage(
            "Đăng ký hoặc khóa thông báo đã thay đổi. Vui lòng bật lại trên thiết bị này.",
          );
          return;
        }
        let verified = serverDevice;
        const verifiedAt = Date.parse(serverDevice.lastVerifiedAt || "");
        const refreshDue =
          !Number.isFinite(verifiedAt) ||
          Date.now() - verifiedAt >= VERIFY_INTERVAL_MS;
        const needsAssociation = serverDevice.status === "unregistered";
        if (needsAssociation) activeSubscriptionRef.current = null;
        if (needsAssociation && intent === "unavailable") {
          setStatus("default");
          setErrorMessage(
            "Vui lòng bấm Bật thông báo để xác nhận lại đăng ký trên thiết bị này.",
          );
          return;
        }
        if (
          needsAssociation &&
          Date.now() - verifyAttemptRef.current < VERIFY_RETRY_MS
        ) {
          setStatus("default");
          setErrorMessage(
            "Vui lòng bấm Bật thông báo để xác minh lại đăng ký trên thiết bị này.",
          );
          return;
        }
        if (
          needsAssociation ||
          (serverDevice.status === "active" &&
            refreshDue &&
            Date.now() - verifyAttemptRef.current >= VERIFY_RETRY_MS)
        ) {
          if (
            !current() ||
            disabledRef.current ||
            ["pending", "disabled"].includes(readDisableIntent() || "")
          )
            return;
          verifyAttemptRef.current = Date.now();
          const saved = await adapter.subscribe(subscription.toJSON());
          if (!current()) return;
          if (!saved.success || saved.deviceState?.status !== "active")
            throw Error(
              saved.message ||
                "Chưa thể xác minh lại đăng ký thông báo. Vui lòng thử lại.",
            );
          if (config.keyId && saved.deviceState.keyId !== config.keyId)
            throw Error(
              "Khóa thông báo vừa thay đổi. Vui lòng bật lại trên thiết bị này.",
            );
          verified = saved.deviceState;
        }
        if (!current() || verified.status !== "active") return;
        activeSubscriptionRef.current = subscription;
        setPreferences(verified.preferences);
        setStatus("active");
        setErrorMessage(null);
      } catch (error) {
        if (!current()) return;
        activeSubscriptionRef.current = null;
        setStatus("error");
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Không thể đồng bộ thông báo. Vui lòng thử lại.",
        );
      }
    };
    syncEpochRef.current = epoch;
    const task = run();
    syncRef.current = task;
    try {
      await task;
    } finally {
      if (syncRef.current === task) syncRef.current = null;
    }
  }, [adapter, loadConfig, options.mockDeviceInfo]);

  useEffect(() => {
    mountedRef.current = true;
    const timer = setTimeout(() => {
      void resyncStatus();
    }, 0);
    return () => {
      mountedRef.current = false;
      invalidateWork();
      clearTimeout(timer);
    };
  }, [invalidateWork, resyncStatus]);
  useEffect(() => {
    const syncVisible = () => {
      if (document.visibilityState === "visible") void resyncStatus();
    };
    const storageChanged = (event: StorageEvent) => {
      if (event.key !== DISABLE_INTENT_KEY && event.key !== null) return;
      // Both disabling and enabling elsewhere invalidate pending responses.
      epochRef.current++;
      const intent = readDisableIntent();
      clearMessages();
      if (intent === "pending" || intent === "disabled") {
        disabledRef.current = true;
        activeSubscriptionRef.current = null;
        setStatus("default");
        setPreferences(null);
      } else disabledRef.current = false;
      syncVisible();
    };
    const message = (event: MessageEvent) => {
      if (event.data?.type === "PHOVIET_PUSH") syncVisible();
    };
    window.addEventListener("focus", syncVisible);
    window.addEventListener("online", syncVisible);
    window.addEventListener("storage", storageChanged);
    document.addEventListener("visibilitychange", syncVisible);
    navigator.serviceWorker?.addEventListener("message", message);
    // Refresh long-lived foreground sessions without posting on every event.
    const timer = setInterval(syncVisible, 60 * 60 * 1000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", syncVisible);
      window.removeEventListener("online", syncVisible);
      window.removeEventListener("storage", storageChanged);
      document.removeEventListener("visibilitychange", syncVisible);
      navigator.serviceWorker?.removeEventListener("message", message);
    };
  }, [clearMessages, resyncStatus]);

  const enablePush = useCallback(async () => {
    if (mutationRef.current) return;
    clearMessages();
    const info = { ...detectDeviceInfo(), ...options.mockDeviceInfo };
    setDeviceInfo(info);
    if (info.isIos && !info.isStandalone) {
      setStatus("ios_not_standalone");
      return;
    }
    if (!info.isSecureContext || !info.isSupported) {
      setStatus("unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setStatus("denied");
      return;
    }
    const cached = configRef.current;
    if (!cached || Date.now() - cached.at > CONFIG_MAX_AGE_MS) {
      // Never await a fetch then prompt: another explicit click is required
      // after the configuration has loaded, keeping the real gesture intact.
      mutationRef.current = true;
      const epoch = ++epochRef.current;
      const current = () => mountedRef.current && epochRef.current === epoch;
      setIsLoading(true);
      try {
        const config = await loadConfig();
        if (!current()) return;
        setStatus(enabledConfig(config) ? "default" : "error");
        if (enabledConfig(config))
          setSuccessMessage(
            "Đã kết nối dịch vụ thông báo. Bấm Bật thông báo để tiếp tục.",
          );
        else
          setErrorMessage(
            config.isBlockedNotice ||
              "Dịch vụ thông báo đang tạm tắt trên máy chủ.",
          );
      } catch {
        if (current()) {
          setStatus("error");
          setErrorMessage(
            "Không thể tải cấu hình thông báo. Vui lòng thử lại.",
          );
        }
      } finally {
        mutationRef.current = false;
        if (mountedRef.current) {
          setIsLoading(false);
          if (epochRef.current !== epoch) void resyncStatus();
        }
      }
      return;
    }
    if (!enabledConfig(cached.value)) {
      setStatus("error");
      setErrorMessage(
        cached.value.isBlockedNotice ||
          "Dịch vụ thông báo đang tạm tắt trên máy chủ.",
      );
      return;
    }
    mutationRef.current = true;
    const epoch = ++epochRef.current;
    const current = () => mountedRef.current && epochRef.current === epoch;
    setIsLoading(true);
    setStatus("subscribing");
    try {
      // The first asynchronous operation is the browser permission request.
      const permission =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      if (!current()) return;
      setDeviceInfo((prev) => ({ ...prev, permission }));
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "default");
        return;
      }
      // Let any earlier auto-registration settle before the explicit mutation.
      await syncRef.current;
      if (!current()) return;
      const config = await loadConfig();
      if (!current()) return;
      if (!enabledConfig(config))
        throw Error(
          config.isBlockedNotice ||
            "Dịch vụ thông báo đang tạm tắt trên máy chủ.",
        );
      await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      });
      let readyTimer: ReturnType<typeof setTimeout> | undefined;
      let registration: ServiceWorkerRegistration;
      try {
        registration = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<never>((_, reject) => {
            readyTimer = setTimeout(
              () => reject(Error("Quá thời gian chờ Service Worker sẵn sàng.")),
              8000,
            );
          }),
        ]);
      } finally {
        clearTimeout(readyTimer);
      }
      if (!current()) return;
      let subscription = await registration.pushManager.getSubscription();
      if (!current()) return;
      if (
        subscription &&
        !isSameApplicationServerKey(
          subscription.options.applicationServerKey,
          config.vapidPublicKey,
        )
      ) {
        await subscription.unsubscribe();
        if (await registration.pushManager.getSubscription())
          throw Error("Chưa thể hủy đăng ký dùng khóa cũ. Vui lòng thử lại.");
        subscription = null;
      }
      if (!current()) return;
      if (!subscription)
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(
            config.vapidPublicKey,
          ) as BufferSource,
        });
      if (!current()) return;
      const raw = subscription.toJSON();
      if (!raw.endpoint || !raw.keys?.p256dh || !raw.keys?.auth)
        throw Error("Dữ liệu đăng ký thông báo không hợp lệ.");
      const saved = await adapter.subscribe(raw);
      if (!current()) return;
      if (!saved.success || saved.deviceState?.status !== "active")
        throw Error(
          saved.message ||
            "Máy chủ chưa xác nhận đăng ký thông báo. Vui lòng thử lại.",
        );
      if (config.keyId && saved.deviceState.keyId !== config.keyId)
        throw Error(
          "Khóa thông báo vừa thay đổi. Vui lòng bật lại trên thiết bị này.",
        );
      // Only successful explicit enable may clear a durable disable intent.
      if (!writeDisableIntent(null)) {
        await adapter.unsubscribe().catch(() => ({ success: false }));
        if (!current()) return;
        await unsubscribeBrowser().catch(() => undefined);
        throw Error(
          "Trình duyệt không lưu được lựa chọn thông báo. Vui lòng cho phép dữ liệu trang web rồi bật lại.",
        );
      }
      disabledRef.current = false;
      disableAttemptRef.current = 0;
      activeSubscriptionRef.current = subscription;
      setPreferences(saved.deviceState.preferences);
      setStatus("active");
      setSuccessMessage("Đã bật thông báo trên thiết bị này thành công.");
    } catch (error) {
      if (current()) {
        activeSubscriptionRef.current = null;
        setStatus("error");
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Không thể bật thông báo. Vui lòng thử lại.",
        );
      }
    } finally {
      mutationRef.current = false;
      if (mountedRef.current) {
        setIsLoading(false);
        if (epochRef.current !== epoch) void resyncStatus();
      }
    }
  }, [
    adapter,
    clearMessages,
    loadConfig,
    options.mockDeviceInfo,
    resyncStatus,
  ]);

  const disablePush = useCallback(async () => {
    if (mutationRef.current) return;
    clearMessages();
    mutationRef.current = true;
    const epoch = ++epochRef.current;
    const current = () => mountedRef.current && epochRef.current === epoch;
    disabledRef.current = true;
    activeSubscriptionRef.current = null;
    // Store only a non-secret intent; never subscription endpoints or keys.
    const persisted = writeDisableIntent("pending");
    setIsLoading(true);
    try {
      await syncRef.current;
      if (!current()) return;
      disableAttemptRef.current = Date.now();
      const removed = await adapter
        .unsubscribe()
        .catch(() => ({ success: false }));
      if (!current()) return;
      let browserRemoved = true;
      try {
        await unsubscribeBrowser();
      } catch {
        browserRemoved = false;
      }
      if (!current()) return;
      setPreferences(null);
      if (!removed.success || !browserRemoved)
        throw Error(
          persisted
            ? "Chưa thể hoàn tất tắt thông báo. Yêu cầu tắt đã được giữ lại để thử lại."
            : "Chưa thể tắt hoặc lưu yêu cầu tắt trên thiết bị. Vui lòng thử lại trước khi đóng trang.",
        );
      writeDisableIntent("disabled");
      setStatus("default");
      setSuccessMessage("Đã tắt thông báo trên thiết bị này.");
    } catch (error) {
      if (current()) {
        setStatus("error");
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Không thể tắt thông báo. Vui lòng thử lại.",
        );
      }
    } finally {
      mutationRef.current = false;
      if (mountedRef.current) {
        setIsLoading(false);
        if (epochRef.current !== epoch) void resyncStatus();
      }
    }
  }, [adapter, clearMessages, resyncStatus]);

  const sendTestPush = useCallback(async () => {
    if (testInFlightRef.current || mutationRef.current) return;
    clearMessages();
    if (!activeSubscriptionRef.current || disabledRef.current) {
      setErrorMessage(
        "Vui lòng bật và xác minh thông báo trên thiết bị trước khi gửi thử.",
      );
      return;
    }
    testInFlightRef.current = true;
    const epoch = epochRef.current;
    const current = () => mountedRef.current && epochRef.current === epoch;
    setIsTesting(true);
    try {
      const id = testRequestIdRef.current || generateRequestId();
      testRequestIdRef.current = id;
      const result = await adapter.sendTestNotification(id);
      if (!current()) return;
      if (result.success) {
        testRequestIdRef.current = null;
        setSuccessMessage(result.message);
      } else setErrorMessage(result.message);
    } catch {
      if (current())
        setErrorMessage("Không thể gửi thông báo thử. Vui lòng thử lại sau.");
    } finally {
      testInFlightRef.current = false;
      if (mountedRef.current) setIsTesting(false);
    }
  }, [adapter, clearMessages]);

  const updatePreferences = useCallback(
    async (patch: Partial<PushPreferences>) => {
      if (
        !adapter.updatePreferences ||
        mutationRef.current ||
        disabledRef.current ||
        !activeSubscriptionRef.current
      )
        return;
      mutationRef.current = true;
      const epoch = ++epochRef.current;
      const current = () => mountedRef.current && epochRef.current === epoch;
      setIsLoading(true);
      try {
        await syncRef.current;
        if (!current()) return;
        const result = await adapter.updatePreferences(patch);
        if (!current()) return;
        if (result.success && result.deviceState?.status === "active") {
          setPreferences(result.deviceState.preferences);
          setSuccessMessage("Đã cập nhật tùy chọn thông báo thành công.");
        } else
          setErrorMessage(
            result.message || "Không thể cập nhật tùy chọn thông báo.",
          );
      } catch {
        if (current())
          setErrorMessage("Không thể cập nhật tùy chọn thông báo.");
      } finally {
        mutationRef.current = false;
        if (mountedRef.current) {
          setIsLoading(false);
          if (epochRef.current !== epoch) void resyncStatus();
        }
      }
    },
    [adapter, resyncStatus],
  );

  return {
    status,
    deviceInfo,
    preferences,
    isLoading: isLoading || !configReady,
    isTesting,
    errorMessage,
    successMessage,
    enablePush,
    disablePush,
    sendTestPush,
    updatePreferences,
    resyncStatus,
    clearMessages,
  };
}
