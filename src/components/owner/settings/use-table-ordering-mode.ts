import { useState, useEffect, useCallback, type FormEvent } from 'react';
import type { TableEntryMode, OrderingSettingsView, PatchOrderingSettingsInput } from '@contracts';
import { fetchOrderingSettings, patchOrderingSettings, MenuApiError } from '@/features/owner/api-client';
import type { TableOrderingModeCardProps } from './TableOrderingModeCard';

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

/** Presentation of ordering policy and CAS updates; new sessions snapshot policy on the server. */
export function useTableOrderingMode({
  ordering,
  initialMode = ordering?.tableEntryMode ?? 'PIN_REQUIRED',
  initialVersion = ordering?.version ?? 1,
  locationPolicy: initialLocationPolicy = ordering?.locationPolicy ?? null,
  onModeUpdated,
}: TableOrderingModeCardProps) {
  const [currentMode, setCurrentMode] = useState<TableEntryMode>(initialMode);
  const [version, setVersion] = useState<number>(initialVersion);
  const [locationPolicy, setLocationPolicy] = useState(initialLocationPolicy);

  // Trạng thái thao tác gửi lệnh
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{
    type: "success" | "error" | "warning";
    message: string;
  } | null>(null);

  // Dialog xác nhận chuyển sang QR Nhanh
  const [showRiskModal, setShowRiskModal] = useState(false);
  const [targetQuickMode, setTargetQuickMode] = useState<
    "QR_QUICK" | "QR_QUICK_WITH_LOCATION"
  >("QR_QUICK");
  const [riskReason, setRiskReason] = useState(
    "Phục vụ cao điểm Tết, khách đông không kịp cung cấp mã PIN",
  );
  const [riskAcknowledged, setRiskAcknowledged] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Đồng bộ cài đặt từ server khi mount
  const syncSettings = useCallback((settings: OrderingSettingsView) => {
    if (settings.tableEntryMode) {
      setCurrentMode(settings.tableEntryMode);
    }
    if (typeof settings.version === "number") {
      setVersion(settings.version);
    }
    if (settings.locationPolicy !== undefined) {
      setLocationPolicy(settings.locationPolicy);
    }
  }, []);

  useEffect(() => {
    if (ordering !== undefined) {
      if (!ordering) return;
      let cancelled = false;
      queueMicrotask(() => { if (!cancelled) syncSettings(ordering); });
      return () => { cancelled = true; };
    }
    let cancelled = false;
    fetchOrderingSettings()
      .then((settings) => {
        if (!cancelled && settings) {
          syncSettings(settings);
        }
      })
      .catch(() => {
        // Giữ state ban đầu nếu fetch lỗi
      });
    return () => {
      cancelled = true;
    };
  }, [ordering, syncSettings]);

  // Hàm thực hiện PATCH server-authoritative
  const executePatchMode = async (
    targetMode: TableEntryMode,
    reason: string,
    acknowledgeRisk: boolean,
  ) => {
    setIsSubmitting(true);
    setStatusFeedback(null);
    setModalError(null);

    const payload: PatchOrderingSettingsInput = {
      requestId: generateRequestId(),
      expectedVersion: version,
      tableEntryMode: targetMode,
      reason: reason.trim(),
      ...(targetMode.startsWith("QR_QUICK")
        ? { acknowledgeRemoteQrRisk: acknowledgeRisk as true }
        : {}),
      ...(targetMode === "QR_QUICK_WITH_LOCATION" && locationPolicy
        ? { locationPolicy }
        : {}),
    };

    try {
      const updated = await patchOrderingSettings(payload);
      syncSettings(updated);
      onModeUpdated?.(updated);
      setShowRiskModal(false);
      setRiskAcknowledged(false);

      const modeName =
        targetMode === "QR_QUICK"
          ? "Quét QR và đặt món nhanh"
          : targetMode === "QR_QUICK_WITH_LOCATION"
            ? "Quét QR nhanh kèm vị trí GPS"
            : "Yêu cầu mã PIN 6 số";

      setStatusFeedback({
        type: "success",
        message: `Đã chuyển sang chế độ "${modeName}". Chế độ mới sẽ áp dụng cho tất cả các phiên bàn được mở tiếp theo.`,
      });
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        if (
          err.status === 409 ||
          err.error?.code === "INVALID_STATE_TRANSITION"
        ) {
          // Xung đột phiên bản -> Tải lại version mới nhất
          try {
            const fresh = await fetchOrderingSettings();
            syncSettings(fresh);
            onModeUpdated?.(fresh);
          } catch {
            // bỏ qua
          }
          const msg =
            "Cài đặt quán vừa được cập nhật ở nơi khác. Đã tải lại dữ liệu mới nhất, vui lòng thử lại.";
          setStatusFeedback({ type: "error", message: msg });
          setModalError(msg);
        } else if (err.status === 429) {
          const waitTime = err.retryAfterSeconds || 60;
          const msg = `Thao tác quá nhanh. Vui lòng thử lại sau ${waitTime} giây.`;
          setStatusFeedback({ type: "warning", message: msg });
          setModalError(msg);
        } else if (
          err.status === 400 ||
          err.error?.code === "VALIDATION_ERROR"
        ) {
          const msg =
            err.error.message ||
            "Dữ liệu yêu cầu không hợp lệ. Vui lòng kiểm tra lại lý do xác nhận.";
          setStatusFeedback({ type: "error", message: msg });
          setModalError(msg);
        } else {
          const msg =
            "Chế độ đặt món nhanh chưa sẵn sàng. Vui lòng kiểm tra cấu hình hệ thống.";
          setStatusFeedback({ type: "error", message: msg });
          setModalError(msg);
        }
      } else {
        const msg =
          "Không thể kết nối máy chủ để cập nhật quy trình bàn. Vui lòng thử lại.";
        setStatusFeedback({ type: "error", message: msg });
        setModalError(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Người dùng bấm chọn mode
  const handleSelectMode = (mode: TableEntryMode) => {
    if (mode === currentMode || isSubmitting) return;

    if (mode === "QR_QUICK" || mode === "QR_QUICK_WITH_LOCATION") {
      // Chuyển sang Quick mode yêu cầu xác nhận rủi ro và nhập lý do
      setTargetQuickMode(mode);
      setRiskAcknowledged(false);
      setModalError(null);
      setShowRiskModal(true);
    } else {
      // Chuyển về PIN_REQUIRED: gửi trực tiếp
      executePatchMode(
        "PIN_REQUIRED",
        "Chuyển về chế độ yêu cầu mã PIN an toàn",
        false,
      );
    }
  };

  const handleConfirmRiskModal = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedReason = riskReason.trim();
    if (trimmedReason.length < 5 || trimmedReason.length > 500) {
      setModalError("Vui lòng nhập lý do cụ thể (từ 5 đến 500 ký tự).");
      return;
    }
    if (!riskAcknowledged) {
      setModalError("Vui lòng tích xác nhận đã hiểu rủi ro đặt món từ xa.");
      return;
    }
    await executePatchMode(targetQuickMode, trimmedReason, true);
  };

  return {
    currentMode, isSubmitting, statusFeedback, setStatusFeedback, showRiskModal, setShowRiskModal,
    targetQuickMode, riskReason, setRiskReason, riskAcknowledged, setRiskAcknowledged,
    modalError, handleSelectMode, handleConfirmRiskModal,
  };
}
