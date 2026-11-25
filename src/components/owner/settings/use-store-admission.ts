import { useState, useEffect, useCallback } from "react";
import type {
  OrderingSettingsView,
  PatchOrderingSettingsInput,
} from "@contracts";
import type { OrderAdmissionType } from "../../shared/admission-types";
import {
  fetchOrderingSettings,
  patchOrderingSettings,
  MenuApiError,
} from "@/features/owner/api-client";
import type { StoreAdmissionControlCardProps } from "./StoreAdmissionControlCard";
import { iosToast } from "@/components/ui/Toast";

interface UncertainCommand {
  requestId: string;
  expectedVersion: number;
  acceptingOrders?: boolean;
  acceptDineIn?: boolean;
  acceptTakeaway?: boolean;
  type: OrderAdmissionType | "master";
  targetState: boolean;
}

const generateRequestId = () => {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

/** Owns confirmed admission commands and immutable ambiguous-retry payloads. */
export function useStoreAdmission({
  ordering,
  onSettingsUpdated,
  masterAccepting = ordering?.acceptingOrders ?? true,
  dineInAccepting = ordering?.acceptDineIn ?? true,
  takeawayAccepting = ordering?.acceptTakeaway ?? true,
  initialVersion = ordering?.version ?? 1,
  onToggleAdmission,
}: StoreAdmissionControlCardProps) {
  const [masterGate, setMasterGate] = useState<boolean>(masterAccepting);
  const [rawDineIn, setRawDineIn] = useState<boolean>(dineInAccepting);
  const [rawTakeaway, setRawTakeaway] = useState<boolean>(takeawayAccepting);
  const [version, setVersion] = useState<number>(initialVersion);
  const [pendingType, setPendingType] = useState<
    OrderAdmissionType | "master" | null
  >(null);

  // Lưu trữ command chưa chắc chắn để Retry bằng đúng requestId ban đầu
  const [uncertainCommand, setUncertainCommand] =
    useState<UncertainCommand | null>(null);

  const [statusFeedback, setStatusFeedback] = useState<{
    text: string;
    type: "success" | "error" | "warning" | "info";
    canRetry?: boolean;
  } | null>(null);

  // Tính toán trạng thái thực tế (Effective availability)
  const isDineInOpen = masterGate && rawDineIn;
  const isTakeawayOpen = masterGate && rawTakeaway;

  const syncSettings = useCallback((settings: OrderingSettingsView) => {
    if (typeof settings.version === "number") {
      setVersion(settings.version);
    }
    if (typeof settings.acceptingOrders === "boolean") {
      setMasterGate(settings.acceptingOrders);
    }
    if (typeof settings.acceptDineIn === "boolean") {
      setRawDineIn(settings.acceptDineIn);
    }
    if (typeof settings.acceptTakeaway === "boolean") {
      setRawTakeaway(settings.acceptTakeaway);
    }
  }, []);

  // Tải trạng thái và version đồng bộ mới nhất từ server khi hiển thị
  useEffect(() => {
    if (ordering !== undefined) {
      if (!ordering) return;
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) syncSettings(ordering);
      });
      return () => {
        cancelled = true;
      };
    }
    let cancelled = false;
    fetchOrderingSettings()
      .then((settings) => {
        if (!cancelled && settings) {
          syncSettings(settings);
        }
      })
      .catch(() => {
        // Giữ nguyên props ban đầu nếu fetch gặp sự cố mạng tạm thời
      });
    return () => {
      cancelled = true;
    };
  }, [ordering, syncSettings]);

  // Xử lý bật/tắt từng kênh (Dine-in / Takeaway)
  const handleToggleChannel = async (
    type: OrderAdmissionType,
    targetState: boolean,
    isRetry = false,
  ) => {
    if (pendingType) return;
    setPendingType(type);
    setStatusFeedback(null);

    // Requirement 2: Giữ nguyên requestId & body nếu là retry của uncertain command
    let cmd: UncertainCommand;
    if (
      isRetry &&
      uncertainCommand &&
      uncertainCommand.type === type &&
      uncertainCommand.targetState === targetState
    ) {
      cmd = uncertainCommand;
    } else {
      cmd = {
        requestId: generateRequestId(),
        expectedVersion: version || 1,
        type,
        targetState,
        ...(type === "dine_in"
          ? { acceptDineIn: targetState }
          : { acceptTakeaway: targetState }),
        // Nếu master gate đang tắt và chủ quán muốn mở lại kênh này, tự động bật master gate
        ...(targetState === true && !masterGate
          ? { acceptingOrders: true }
          : {}),
      };
    }

    try {
      if (onToggleAdmission) {
        const success = await onToggleAdmission(type, targetState);
        if (success) {
          setUncertainCommand(null);
          if (type === "dine_in") setRawDineIn(targetState);
          if (type === "takeaway") setRawTakeaway(targetState);
          if (targetState && !masterGate) setMasterGate(true);
          const text = targetState
            ? `Đã mở nhận đơn ${type === "dine_in" ? "tại bàn" : "mang đi"}.`
            : `Đã tạm dừng nhận đơn ${type === "dine_in" ? "tại bàn" : "mang đi"}.`;
          setStatusFeedback({ type: "success", text });
          iosToast.success(text);
        } else {
          const text = "Không thể thay đổi trạng thái nhận đơn. Vui lòng thử lại.";
          setStatusFeedback({ type: "error", text });
          iosToast.error(text);
        }
      } else {
        const payload: PatchOrderingSettingsInput = {
          requestId: cmd.requestId,
          expectedVersion: cmd.expectedVersion,
          ...(cmd.acceptingOrders !== undefined
            ? { acceptingOrders: cmd.acceptingOrders }
            : {}),
          ...(cmd.acceptDineIn !== undefined
            ? { acceptDineIn: cmd.acceptDineIn }
            : {}),
          ...(cmd.acceptTakeaway !== undefined
            ? { acceptTakeaway: cmd.acceptTakeaway }
            : {}),
        };

        const result = await patchOrderingSettings(payload);

        // THÀNH CÔNG: Xóa command uncertain và đồng bộ state mới từ server
        setUncertainCommand(null);
        syncSettings(result);
        onSettingsUpdated?.(result);
        const text = targetState
          ? `Đã mở nhận đơn ${type === "dine_in" ? "tại bàn" : "mang đi"}.`
          : `Đã tạm dừng nhận đơn ${type === "dine_in" ? "tại bàn" : "mang đi"}.`;
        setStatusFeedback({ type: "success", text });
        iosToast.success(text);
      }
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        if (err.status === 429) {
          // Bị giới hạn tần suất -> lưu cmd để chủ quán thử lại sau khoảng thời gian này
          setUncertainCommand(cmd);
          const text = `Thao tác quá nhanh. Vui lòng thử lại sau ${err.retryAfterSeconds || 60} giây.`;
          setStatusFeedback({ type: "error", text, canRetry: true });
          iosToast.warning(text);
        } else if (
          err.error?.code === "INVALID_STATE_TRANSITION" ||
          err.status === 409
        ) {
          // Xung đột phiên bản dữ liệu -> xóa cmd cũ và tải lại phiên bản mới nhất
          setUncertainCommand(null);
          try {
            const fresh = await fetchOrderingSettings();
            syncSettings(fresh);
            onSettingsUpdated?.(fresh);
          } catch {
            // bỏ qua lỗi fetch lại
          }
          const text = "Cài đặt quán vừa được cập nhật ở nơi khác. Đã tải lại dữ liệu mới nhất, vui lòng thử lại.";
          setStatusFeedback({ type: "error", text });
          iosToast.error(text);
        } else if (err.status >= 500 || err.error?.code === "INTERNAL_ERROR") {
          // 5xx / Lỗi máy chủ -> UNCERTAIN: lưu cmd và cho phép retry với cùng requestId
          setUncertainCommand(cmd);
          setStatusFeedback({
            type: "warning",
            text: 'Kết nối bị gián đoạn hoặc phản hồi chậm. Chưa rõ trạng thái đã được lưu hay chưa. Bấm "Thử lại" để kiểm tra lại.',
            canRetry: true,
          });
        } else {
          setUncertainCommand(null);
          const text =
            err.message ||
            "Không thể thay đổi trạng thái nhận đơn. Vui lòng thử lại.";
          setStatusFeedback({ type: "error", text });
          iosToast.error(text);
        }
      } else {
        // Lỗi mạng client (TypeError: Failed to fetch) -> UNCERTAIN
        setUncertainCommand(cmd);
        setStatusFeedback({
          type: "warning",
          text: 'Lỗi mạng khi cập nhật trạng thái nhận đơn. Bấm "Thử lại" để tiếp tục yêu cầu với đúng mã ban đầu.',
          canRetry: true,
        });
      }
    } finally {
      setPendingType(null);
    }
  };

  // Xử lý bật/tắt công tắc nhận đơn tổng (Master Gate)
  const handleToggleMaster = async (targetState: boolean, isRetry = false) => {
    if (pendingType) return;
    setPendingType("master");
    setStatusFeedback(null);

    let cmd: UncertainCommand;
    if (
      isRetry &&
      uncertainCommand &&
      uncertainCommand.type === "master" &&
      uncertainCommand.targetState === targetState
    ) {
      cmd = uncertainCommand;
    } else {
      cmd = {
        requestId: generateRequestId(),
        expectedVersion: version || 1,
        type: "master",
        targetState,
        acceptingOrders: targetState,
      };
    }

    try {
      if (onToggleAdmission) {
        const success = await onToggleAdmission("master", targetState);
        if (success) {
          setUncertainCommand(null);
          setMasterGate(targetState);
          const text = targetState
            ? "Quán đã mở nhận đơn trở lại."
            : "Quán đã tạm ngưng nhận đơn.";
          setStatusFeedback({ type: "success", text });
          iosToast.success(text);
        }
      } else {
        const result = await patchOrderingSettings({
          requestId: cmd.requestId,
          expectedVersion: cmd.expectedVersion,
          acceptingOrders: targetState,
        });
        setUncertainCommand(null);
        syncSettings(result);
        onSettingsUpdated?.(result);
        const text = targetState
          ? "Quán đã mở nhận đơn trở lại."
          : "Quán đã tạm ngưng nhận đơn.";
        setStatusFeedback({ type: "success", text });
        iosToast.success(text);
      }
    } catch (err: unknown) {
      if (
        err instanceof MenuApiError &&
        (err.status >= 500 || err.error?.code === "INTERNAL_ERROR")
      ) {
        setUncertainCommand(cmd);
        setStatusFeedback({
          type: "warning",
          text: 'Kết nối phản hồi chậm khi cập nhật công tắc tổng. Bấm "Thử lại" để tiếp tục.',
          canRetry: true,
        });
      } else if (err instanceof MenuApiError && err.status === 409) {
        setUncertainCommand(null);
        try {
          const fresh = await fetchOrderingSettings();
          syncSettings(fresh);
          onSettingsUpdated?.(fresh);
        } catch {
          // ignore
        }
        const text = "Phiên bản cài đặt đã thay đổi. Đã tải lại dữ liệu mới nhất.";
        setStatusFeedback({ type: "error", text });
        iosToast.error(text);
      } else {
        const text = "Không thể cập nhật công tắc nhận đơn tổng.";
        setStatusFeedback({ type: "error", text });
        iosToast.error(text);
      }
    } finally {
      setPendingType(null);
    }
  };

  return {
    masterGate,
    rawDineIn,
    rawTakeaway,
    pendingType,
    uncertainCommand,
    statusFeedback,
    setStatusFeedback,
    setUncertainCommand,
    isDineInOpen,
    isTakeawayOpen,
    handleToggleChannel,
    handleToggleMaster,
  };
}
