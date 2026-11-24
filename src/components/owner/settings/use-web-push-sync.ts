import { useCallback, useEffect, type Dispatch, type RefObject, type SetStateAction } from "react";
import { detectDeviceInfo, isSameApplicationServerKey } from "@/features/owner/web-push-client";
import type {
  OwnerWebPushAdapter,
  PushPreferences,
  WebPushConfig,
  WebPushDeviceInfo,
  WebPushStatus,
} from "@/features/owner/web-push-types";
import {
  DISABLE_INTENT_KEY, VERIFY_INTERVAL_MS, VERIFY_RETRY_MS, browserSubscription,
  enabledConfig, readDisableIntent, unsubscribeBrowser, writeDisableIntent,
} from "./web-push-browser";

export interface WebPushWork {
  activeSubscription: PushSubscription | null;
  disabled: boolean;
  config: { value: WebPushConfig; at: number } | null;
  sync: Promise<void> | null;
  syncEpoch: number;
  mutating: boolean;
  verifyAttempt: number;
  disableAttempt: number;
  epoch: number;
  mounted: boolean;
}

export interface WebPushContext {
  adapter: OwnerWebPushAdapter;
  mockDeviceInfo?: Partial<WebPushDeviceInfo>;
  workRef: RefObject<WebPushWork>;
  clearMessages: () => void;
  setDeviceInfo: Dispatch<SetStateAction<WebPushDeviceInfo>>;
  setErrorMessage: (message: string | null) => void;
  setPreferences: (preferences: PushPreferences | null) => void;
  setStatus: (status: WebPushStatus) => void;
}

export function useWebPushSync({
  adapter,
  mockDeviceInfo,
  workRef,
  clearMessages,
  setConfigReady,
  setDeviceInfo,
  setErrorMessage,
  setPreferences,
  setStatus,
}: WebPushContext & { setConfigReady: (ready: boolean) => void }) {
  const loadConfig = useCallback(async () => {
    try {
      const config = await adapter.getConfig();
      workRef.current.config = { value: config, at: Date.now() };
      return config;
    } finally {
      if (workRef.current.mounted) setConfigReady(true);
    }
  }, [adapter, setConfigReady, workRef]);

  const resyncStatus = useCallback(async () => {
    if (typeof window === "undefined" || workRef.current.mutating) return;
    while (workRef.current.sync) {
      if (workRef.current.syncEpoch === workRef.current.epoch) return workRef.current.sync;
      await workRef.current.sync;
      if (!workRef.current.mounted || workRef.current.mutating) return;
    }
    const epoch = workRef.current.epoch;
    const current = () =>
      workRef.current.mounted && workRef.current.epoch === epoch && !workRef.current.mutating;
    const run = async () => {
      const info = { ...detectDeviceInfo(), ...mockDeviceInfo };
      setDeviceInfo(info);
      if (info.isIos && !info.isStandalone) {
        workRef.current.activeSubscription = null;
        setStatus("ios_not_standalone");
        return;
      }
      if (!info.isSecureContext || !info.isSupported) {
        workRef.current.activeSubscription = null;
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
          workRef.current.disabled || intent === "pending" || intent === "disabled";
        if (!explicitlyDisabled && info.permission === "denied") {
          workRef.current.activeSubscription = null;
          setStatus("denied");
          return;
        }
        if (!explicitlyDisabled && !enabledConfig(config)) {
          workRef.current.activeSubscription = null;
          setStatus("default");
          setErrorMessage(
            config.isBlockedNotice ||
              "Dịch vụ thông báo đang tạm tắt. Vui lòng thử lại sau.",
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
          workRef.current.activeSubscription = null;
          workRef.current.disabled = true;
          if (
            intent === "pending" ||
            !serverDevice ||
            serverDevice.status === "active" ||
            browserReadFailed ||
            subscription
          ) {
            if (Date.now() - workRef.current.disableAttempt < VERIFY_RETRY_MS) {
              setStatus("error");
              setErrorMessage(
                "Đang chờ hoàn tất tắt thông báo. Vui lòng thử kết nối lại sau ít phút.",
              );
              return;
            }
            workRef.current.disableAttempt = Date.now();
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
            "Chưa thể xác minh đăng ký thông báo. Vui lòng thử kết nối lại.",
          );
        if (!enabledConfig(config)) {
          workRef.current.activeSubscription = null;
          setStatus("default");
          setErrorMessage(
            config.isBlockedNotice ||
              "Dịch vụ thông báo đang tạm tắt. Vui lòng thử lại sau.",
          );
          return;
        }
        if (info.permission === "denied") {
          workRef.current.activeSubscription = null;
          setStatus("denied");
          return;
        }
        if (info.permission !== "granted" || !subscription) {
          workRef.current.activeSubscription = null;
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
          workRef.current.activeSubscription = null;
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
        if (needsAssociation) workRef.current.activeSubscription = null;
        if (needsAssociation && intent === "unavailable") {
          setStatus("default");
          setErrorMessage(
            "Vui lòng bấm Bật thông báo để xác nhận lại đăng ký trên thiết bị này.",
          );
          return;
        }
        if (
          needsAssociation &&
          Date.now() - workRef.current.verifyAttempt < VERIFY_RETRY_MS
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
            Date.now() - workRef.current.verifyAttempt >= VERIFY_RETRY_MS)
        ) {
          if (
            !current() ||
            workRef.current.disabled ||
            ["pending", "disabled"].includes(readDisableIntent() || "")
          )
            return;
          workRef.current.verifyAttempt = Date.now();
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
        workRef.current.activeSubscription = subscription;
        setPreferences(verified.preferences);
        setStatus("active");
        setErrorMessage(null);
      } catch (error) {
        if (!current()) return;
        workRef.current.activeSubscription = null;
        setStatus("error");
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Không thể đồng bộ thông báo. Vui lòng thử lại.",
        );
      }
    };
    workRef.current.syncEpoch = epoch;
    const task = run();
    workRef.current.sync = task;
    try {
      await task;
    } finally {
      if (workRef.current.sync === task) workRef.current.sync = null;
    }
  }, [
    adapter, loadConfig, mockDeviceInfo, setDeviceInfo, setErrorMessage,
    setPreferences, setStatus, workRef,
  ]);

  useEffect(() => {
    const work = workRef.current;
    work.mounted = true;
    const timer = setTimeout(() => {
      void resyncStatus();
    }, 0);
    return () => {
      work.mounted = false;
      work.epoch += 1;
      clearTimeout(timer);
    };
  }, [resyncStatus, workRef]);
  useEffect(() => {
    const syncVisible = () => {
      if (document.visibilityState === "visible") void resyncStatus();
    };
    const storageChanged = (event: StorageEvent) => {
      if (event.key !== DISABLE_INTENT_KEY && event.key !== null) return;
      // Both disabling and enabling elsewhere invalidate pending responses.
      workRef.current.epoch++;
      const intent = readDisableIntent();
      clearMessages();
      if (intent === "pending" || intent === "disabled") {
        workRef.current.disabled = true;
        workRef.current.activeSubscription = null;
        setStatus("default");
        setPreferences(null);
      } else workRef.current.disabled = false;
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
  }, [clearMessages, resyncStatus, setPreferences, setStatus, workRef]);

  return { loadConfig, resyncStatus };
}
