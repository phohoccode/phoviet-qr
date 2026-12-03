import { useCallback, useRef } from "react";
import type { PushPreferences, WebPushConfig } from "@/features/owner/web-push-types";
import {
  detectDeviceInfo, generateRequestId, isSameApplicationServerKey, urlBase64ToUint8Array,
} from "@/features/owner/web-push-client";
import {
  CONFIG_MAX_AGE_MS, enabledConfig, unsubscribeBrowser, writeDisableIntent,
} from "./web-push-browser";
import { iosToast } from "@/components/ui/Toast";
import type { WebPushContext } from "./use-web-push-sync";

interface WebPushCommandContext extends WebPushContext {
  loadConfig: () => Promise<WebPushConfig>;
  resyncStatus: () => Promise<void>;
  setIsLoading: (loading: boolean) => void;
  setIsTesting: (testing: boolean) => void;
  setSuccessMessage: (message: string | null) => void;
}

export function useWebPushCommands({
  adapter,
  mockDeviceInfo,
  workRef,
  clearMessages,
  loadConfig,
  resyncStatus,
  setDeviceInfo,
  setErrorMessage,
  setIsLoading,
  setIsTesting,
  setPreferences,
  setStatus,
  setSuccessMessage,
}: WebPushCommandContext) {
  const testInFlightRef = useRef(false);
  const testRequestIdRef = useRef<string | null>(null);

  const enablePush = useCallback(async () => {
    if (workRef.current.mutating) return;
    clearMessages();
    const info = { ...detectDeviceInfo(), ...mockDeviceInfo };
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
    const cached = workRef.current.config;
    if (!cached || Date.now() - cached.at > CONFIG_MAX_AGE_MS) {
      // Never await a fetch then prompt: another explicit click is required
      // after the configuration has loaded, keeping the real gesture intact.
      workRef.current.mutating = true;
      const epoch = ++workRef.current.epoch;
      const current = () => workRef.current.mounted && workRef.current.epoch === epoch;
      setIsLoading(true);
      try {
        const config = await loadConfig();
        if (!current()) return;
        setStatus(enabledConfig(config) ? "default" : "error");
        if (enabledConfig(config)) {
          setSuccessMessage("Đã kết nối thông báo");
          iosToast.success("Đã kết nối thông báo");
        } else {
          const message =
            config.isBlockedNotice ||
            "Dịch vụ thông báo đang tạm tắt. Vui lòng thử lại sau.";
          setErrorMessage(message);
          iosToast.error(message);
        }
      } catch {
        if (current()) {
          const message =
            "Không thể tải cấu hình thông báo. Vui lòng thử lại.";
          setStatus("error");
          setErrorMessage(message);
          iosToast.error(message);
        }
      } finally {
        workRef.current.mutating = false;
        if (workRef.current.mounted) {
          setIsLoading(false);
          if (workRef.current.epoch !== epoch) void resyncStatus();
        }
      }
      return;
    }
    if (!enabledConfig(cached.value)) {
      const message =
        cached.value.isBlockedNotice ||
        "Dịch vụ thông báo đang tạm tắt. Vui lòng thử lại sau.";
      setStatus("error");
      setErrorMessage(message);
      iosToast.error(message);
      return;
    }
    workRef.current.mutating = true;
    const epoch = ++workRef.current.epoch;
    const current = () => workRef.current.mounted && workRef.current.epoch === epoch;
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
      await workRef.current.sync;
      if (!current()) return;
      const config = await loadConfig();
      if (!current()) return;
      if (!enabledConfig(config))
        throw Error(
          config.isBlockedNotice ||
            "Dịch vụ thông báo đang tạm tắt. Vui lòng thử lại sau.",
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
              () => reject(Error("Trình duyệt mất quá nhiều thời gian để sẵn sàng. Vui lòng thử lại.")),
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
          throw Error("Không thể làm mới cài đặt thông báo. Vui lòng thử lại.");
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
            "Chưa thể xác nhận đăng ký thông báo. Vui lòng thử lại.",
        );
      if (config.keyId && saved.deviceState.keyId !== config.keyId)
        throw Error(
          "Cài đặt thông báo vừa thay đổi. Vui lòng bật lại trên thiết bị này.",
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
      workRef.current.disabled = false;
      workRef.current.disableAttempt = 0;
      workRef.current.activeSubscription = subscription;
      setPreferences(saved.deviceState.preferences);
      setStatus("active");
      setSuccessMessage("Đã bật thông báo");
      iosToast.success("Đã bật thông báo");
    } catch (error) {
      if (current()) {
        workRef.current.activeSubscription = null;
        const message =
          error instanceof Error
            ? error.message
            : "Không thể bật thông báo. Vui lòng thử lại.";
        setStatus("error");
        setErrorMessage(message);
        iosToast.error(message);
      }
    } finally {
      workRef.current.mutating = false;
      if (workRef.current.mounted) {
        setIsLoading(false);
        if (workRef.current.epoch !== epoch) void resyncStatus();
      }
    }
  }, [
    adapter,
    clearMessages,
    loadConfig,
    mockDeviceInfo,
    resyncStatus,
    setDeviceInfo,
    setErrorMessage,
    setIsLoading,
    setPreferences,
    setStatus,
    setSuccessMessage,
    workRef,
  ]);

  const disablePush = useCallback(async () => {
    if (workRef.current.mutating) return;
    clearMessages();
    workRef.current.mutating = true;
    const epoch = ++workRef.current.epoch;
    const current = () => workRef.current.mounted && workRef.current.epoch === epoch;
    workRef.current.disabled = true;
    workRef.current.activeSubscription = null;
    // Store only a non-secret intent; never subscription endpoints or keys.
    const persisted = writeDisableIntent("pending");
    setIsLoading(true);
    try {
      await workRef.current.sync;
      if (!current()) return;
      workRef.current.disableAttempt = Date.now();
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
      setSuccessMessage("Đã tắt thông báo");
      iosToast.info("Đã tắt thông báo");
    } catch (error) {
      if (current()) {
        const message =
          error instanceof Error
            ? error.message
            : "Không thể tắt thông báo. Vui lòng thử lại.";
        setStatus("error");
        setErrorMessage(message);
        iosToast.error(message);
      }
    } finally {
      workRef.current.mutating = false;
      if (workRef.current.mounted) {
        setIsLoading(false);
        if (workRef.current.epoch !== epoch) void resyncStatus();
      }
    }
  }, [
    adapter, clearMessages, resyncStatus, setErrorMessage, setIsLoading,
    setPreferences, setStatus, setSuccessMessage, workRef,
  ]);

  const sendTestPush = useCallback(async () => {
    if (testInFlightRef.current || workRef.current.mutating) return;
    clearMessages();
    if (!workRef.current.activeSubscription || workRef.current.disabled) {
      const message =
        "Vui lòng bật và xác minh thông báo trên thiết bị trước khi gửi thử.";
      setErrorMessage(message);
      iosToast.error(message);
      return;
    }
    testInFlightRef.current = true;
    const epoch = workRef.current.epoch;
    const current = () => workRef.current.mounted && workRef.current.epoch === epoch;
    setIsTesting(true);
    try {
      const id = testRequestIdRef.current || generateRequestId();
      testRequestIdRef.current = id;
      const result = await adapter.sendTestNotification(id);
      if (!current()) return;
      if (result.success) {
        testRequestIdRef.current = null;
        setSuccessMessage("Đã gửi thử nghiệm");
        iosToast.success("Đã gửi thử nghiệm");
      } else {
        setErrorMessage(result.message);
        iosToast.error(result.message);
      }
    } catch {
      if (current()) {
        const message = "Không thể gửi thông báo thử. Vui lòng thử lại sau.";
        setErrorMessage(message);
        iosToast.error(message);
      }
    } finally {
      testInFlightRef.current = false;
      if (workRef.current.mounted) setIsTesting(false);
    }
  }, [adapter, clearMessages, setErrorMessage, setIsTesting, setSuccessMessage, workRef]);

  const updatePreferences = useCallback(
    async (patch: Partial<PushPreferences>) => {
      if (
        !adapter.updatePreferences ||
        workRef.current.mutating ||
        workRef.current.disabled ||
        !workRef.current.activeSubscription
      )
        return;
      workRef.current.mutating = true;
      const epoch = ++workRef.current.epoch;
      const current = () => workRef.current.mounted && workRef.current.epoch === epoch;
      setIsLoading(true);
      try {
        await workRef.current.sync;
        if (!current()) return;
        const result = await adapter.updatePreferences(patch);
        if (!current()) return;
        if (result.success && result.deviceState?.status === "active") {
          setPreferences(result.deviceState.preferences);
          setSuccessMessage("Đã lưu tùy chọn");
          iosToast.success("Đã lưu tùy chọn");
        } else {
          const message =
            result.message || "Không thể cập nhật tùy chọn thông báo.";
          setErrorMessage(message);
          iosToast.error(message);
        }
      } catch {
        if (current()) {
          const message = "Không thể cập nhật tùy chọn thông báo.";
          setErrorMessage(message);
          iosToast.error(message);
        }
      } finally {
        workRef.current.mutating = false;
        if (workRef.current.mounted) {
          setIsLoading(false);
          if (workRef.current.epoch !== epoch) void resyncStatus();
        }
      }
    },
    [adapter, resyncStatus, setErrorMessage, setIsLoading, setPreferences, setSuccessMessage, workRef],
  );

  return { enablePush, disablePush, sendTestPush, updatePreferences };
}
