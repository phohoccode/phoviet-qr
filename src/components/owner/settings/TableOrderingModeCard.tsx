"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  KeyRound,
  Zap,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Info,
} from "lucide-react";
import type {
  TableEntryMode,
  OrderingSettingsView,
  PatchOrderingSettingsInput,
} from "@contracts";
import {
  fetchOrderingSettings,
  patchOrderingSettings,
  MenuApiError,
} from "@/features/owner/api-client";

export interface TableOrderingModeCardProps {
  ordering?: OrderingSettingsView;
  initialMode?: TableEntryMode;
  initialVersion?: number;
  locationPolicy?: {
    latitude: number;
    longitude: number;
    radiusMeters: number;
    maxAccuracyMeters: number;
  } | null;
  isDineInAccepting?: boolean;
  onModeUpdated?: (settings: OrderingSettingsView) => void;
  className?: string;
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

/**
 * TableOrderingModeCard — Cài đặt quy trình nhận đơn tại bàn (TẾT QR QUICK + EXCLUSIVE TABLE SESSION I02).
 */
export const TableOrderingModeCard: React.FC<TableOrderingModeCardProps> = ({
  ordering,
  initialMode = ordering?.tableEntryMode ?? "PIN_REQUIRED",
  initialVersion = ordering?.version ?? 1,
  locationPolicy: initialLocationPolicy = ordering?.locationPolicy ?? null,
  isDineInAccepting = ordering ? ordering.acceptDineIn : true,
  onModeUpdated,
  className = "",
}) => {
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
  }, [syncSettings]);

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

  const handleConfirmRiskModal = async (e: React.FormEvent) => {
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

  return (
    <section
      className={`p-5 bg-white rounded-2xl border border-[#E9ECEA] shadow-xs space-y-4 ${className}`}
      aria-labelledby="table-ordering-mode-heading"
    >
      {/* 1. Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <div className="flex items-center gap-2">
            <h4
              id="table-ordering-mode-heading"
              className="text-sm font-bold text-[#1D2522]"
            >
              Quy trình đặt món tại bàn (Dine-in Admission)
            </h4>
            <span
              className={`text-[10px] whitespace-nowrap font-bold px-2 py-0.5 rounded-full border ${
                currentMode === "PIN_REQUIRED"
                  ? "bg-[#F1F3F2] text-[#55605C] border-[#DDE2E0]"
                  : "bg-[#ECFDF3] text-[#027A48] border-[#ABEFC6]"
              }`}
            >
              {currentMode === "PIN_REQUIRED" ? "Mã PIN 6 số" : "QR Đặt nhanh"}
            </span>
          </div>
          <p className="text-xs text-[#727B77] mt-0.5 leading-relaxed">
            Chọn cách khách vào thực đơn khi quét mã QR bàn. Dịp lễ Tết hoặc giờ
            cao điểm có thể bật đặt nhanh để giảm tải phục vụ.
          </p>
        </div>
      </div>

      {/* Cảnh báo khi Dine-in đang bị tạm dừng ở StoreAdmissionControlCard */}
      {!isDineInAccepting && (
        <div className="p-3 rounded-xl bg-[#FEF6EE] border border-[#F9DBAF] text-xs text-[#8A4D00] flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[#B54708] shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed">
            <span className="font-bold text-[#B54708]">
              Kênh tại bàn đang tạm dừng nhận đơn.{" "}
            </span>
            <span>
              Khách quét mã QR tại bàn lúc này chỉ có thể xem thực đơn. Bật lại
              kênh Tại bàn trong phần Tiếp nhận đơn hàng phía trên để khách có
              thể gửi đơn.
            </span>
          </div>
        </div>
      )}

      {/* Thông báo phản hồi kết quả thao tác */}
      {statusFeedback && (
        <div
          role="status"
          aria-live="polite"
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2.5 ${
            statusFeedback.type === "success"
              ? "bg-[#ECFDF3] border-[#ABEFC6] text-[#027A48]"
              : statusFeedback.type === "error"
                ? "bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]"
                : "bg-[#FEF6EE] border-[#F9DBAF] text-[#8A4D00]"
          }`}
        >
          <div className="flex items-center gap-2">
            {statusFeedback.type === "success" && (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#12B76A]" />
            )}
            {statusFeedback.type === "error" && (
              <AlertCircle className="w-4 h-4 shrink-0 text-[#D92D20]" />
            )}
            {statusFeedback.type === "warning" && (
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#B54708]" />
            )}
            <span>{statusFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusFeedback(null)}
            className="text-[11px] font-bold underline px-1 py-0.5 shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {/* 2. Danh sách 2 Lựa Chọn Cốt Lõi + 1 Lựa Chọn Phụ */}
      <div className="space-y-3 pt-1">
        {/* LỰA CHỌN 1: YÊU CẦU MÃ PIN 6 SỐ */}
        <div
          onClick={() => handleSelectMode("PIN_REQUIRED")}
          className={`p-4 rounded-xl border cursor-pointer transition-all flex items-start gap-3.5 ${
            currentMode === "PIN_REQUIRED"
              ? "bg-[#FAFBFB] border-[#1D725E] ring-2 ring-[#1D725E]/15 shadow-xs"
              : "bg-white border-[#E9ECEA] hover:border-[#C6E7DC] hover:bg-[#FAFBFB]"
          }`}
        >
          <div className="pt-0.5">
            <input
              type="radio"
              name="tableEntryMode"
              id="mode-pin-required"
              checked={currentMode === "PIN_REQUIRED"}
              onChange={() => handleSelectMode("PIN_REQUIRED")}
              disabled={isSubmitting}
              className="w-4 h-4 text-[#1D725E] focus:ring-[#1D725E]"
            />
          </div>
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <label
                htmlFor="mode-pin-required"
                className="text-xs font-bold text-[#1D2522] cursor-pointer"
              >
                1. Yêu cầu mã PIN 6 số (Khuyên dùng ngày thường)
              </label>
              <span className="text-[10px] whitespace-nowrap font-semibold px-2 py-0.5 rounded-full bg-[#E8F4F0] text-[#1D725E]">
                An toàn cao
              </span>
              {currentMode === "PIN_REQUIRED" && (
                <span className="text-[10px] whitespace-nowrap font-bold px-1.5 py-0.5 rounded-md bg-[#1D725E] text-white">
                  Đang áp dụng
                </span>
              )}
            </div>
            <p className="text-xs text-[#55605C] leading-relaxed">
              Khách quét mã QR tại bàn bắt buộc nhập mã PIN 6 số do nhân viên
              quán cung cấp trước khi có thể xem thực đơn và đặt món. Giúp kiểm
              soát chính xác khách ngồi đúng bàn.
            </p>
          </div>
          <div className="shrink-0 w-8 h-8 rounded-lg bg-[#F7F8F7] text-[#55605C] flex items-center justify-center">
            <KeyRound className="w-4 h-4" />
          </div>
        </div>

        {/* LỰA CHỌN 2: QUÉT QR VÀ ĐẶT MÓN NHANH (TẾT / CAO ĐIỂM) */}
        <div
          onClick={() => handleSelectMode("QR_QUICK")}
          className={`p-4 rounded-xl border cursor-pointer transition-all flex flex-col gap-2.5 ${
            currentMode === "QR_QUICK"
              ? "bg-[#FAFBFB] border-[#1D725E] ring-2 ring-[#1D725E]/15 shadow-xs"
              : "bg-white border-[#E9ECEA] hover:border-[#C6E7DC] hover:bg-[#FAFBFB]"
          }`}
        >
          <div className="flex items-start gap-3.5">
            <div className="pt-0.5">
              <input
                type="radio"
                name="tableEntryMode"
                id="mode-qr-quick"
                checked={currentMode === "QR_QUICK"}
                onChange={() => handleSelectMode("QR_QUICK")}
                disabled={isSubmitting}
                className="w-4 h-4 text-[#1D725E] focus:ring-[#1D725E]"
              />
            </div>
            <div className="flex-1 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <label
                  htmlFor="mode-qr-quick"
                  className="text-xs font-bold text-[#1D2522] cursor-pointer"
                >
                  2. Quét QR và đặt món nhanh (Thích hợp giờ cao điểm / Tết)
                </label>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#ECFDF3] text-[#027A48] border border-[#ABEFC6]">
                  0 PIN · Đặt nhanh
                </span>
                {currentMode === "QR_QUICK" && (
                  <span className="text-[10px] whitespace-nowrap font-bold px-1.5 py-0.5 rounded-md bg-[#1D725E] text-white">
                    Đang áp dụng
                  </span>
                )}
              </div>
              <p className="text-xs text-[#55605C] leading-relaxed">
                Khách quét QR để xem thực đơn và đặt món, không cần PIN. Bàn
                được khóa cho thiết bị đặt đơn đầu tiên, ngăn đặt trùng và bảo
                vệ thông tin riêng tư.
              </p>
            </div>
            <div className="shrink-0 w-8 h-8 rounded-lg bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center">
              <Zap className="w-4 h-4" />
            </div>
          </div>

          {/* CẢNH BÁO RỦI RO NGẮN NGAY DƯỚI QR QUICK (YÊU CẦU ĐẶC TẢ) */}
          <div className="ml-7 p-2.5 rounded-lg bg-[#FEF6EE] border border-[#F9DBAF] text-[11px] text-[#8A4D00] flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 text-[#B54708] shrink-0 mt-0.5" />
            <span className="leading-relaxed">
              <strong>Lưu ý rủi ro:</strong> Mã QR tại bàn là mã cố định. Người
              có ảnh QR có thể thử đặt món từ xa. Hãy theo dõi các đơn bất
              thường trên màn hình đơn hàng.
            </span>
          </div>
        </div>

        {/* LỰA CHỌN PHỤ: QUÉT QR KÈM ĐỊNH VỊ GPS */}
        {/* <div
          onClick={() => handleSelectMode("QR_QUICK_WITH_LOCATION")}
          className={`p-4 rounded-xl border cursor-pointer transition-all flex items-start gap-3.5 ${
            currentMode === "QR_QUICK_WITH_LOCATION"
              ? "bg-[#FAFBFB] border-[#1D725E] ring-2 ring-[#1D725E]/15 shadow-xs"
              : "bg-white border-[#E9ECEA] hover:border-[#C6E7DC] hover:bg-[#FAFBFB]"
          }`}
        >
          <div className="pt-0.5">
            <input
              type="radio"
              name="tableEntryMode"
              id="mode-qr-quick-location"
              checked={currentMode === "QR_QUICK_WITH_LOCATION"}
              onChange={() => handleSelectMode("QR_QUICK_WITH_LOCATION")}
              disabled={isSubmitting}
              className="w-4 h-4 text-[#1D725E] focus:ring-[#1D725E]"
            />
          </div>
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <label
                htmlFor="mode-qr-quick-location"
                className="text-xs font-bold text-[#1D2522] cursor-pointer"
              >
                3. Quét QR nhanh kèm vị trí GPS (Lựa chọn phụ hỗ trợ)
              </label>
              <span className="text-[10px] whitespace-nowrap font-semibold px-2 py-0.5 rounded-full bg-[#F0F9FF] text-[#026AA2]">
                GPS-assisted
              </span>
              {currentMode === "QR_QUICK_WITH_LOCATION" && (
                <span className="text-[10px] whitespace-nowrap font-bold px-1.5 py-0.5 rounded-md bg-[#1D725E] text-white">
                  Đang áp dụng
                </span>
              )}
            </div>
            <p className="text-xs text-[#55605C] leading-relaxed">
              Yêu cầu trình duyệt khách chia sẻ vị trí để hỗ trợ kiểm tra bán
              kính quanh quán. Lưu ý: GPS chỉ hỗ trợ phát hiện từ xa chứ không
              chứng minh khách ngồi đúng bàn. Khách từ chối GPS sẽ tự động
              chuyển về nhập mã PIN.
            </p>
            {locationPolicy && (
              <div className="text-[11px] text-[#026AA2] font-medium pt-1">
                Bán kính: {locationPolicy.radiusMeters}m · Độ chính xác tối đa:{" "}
                {locationPolicy.maxAccuracyMeters}m
              </div>
            )}
          </div>
          <div className="shrink-0 w-8 h-8 rounded-lg bg-[#F0F9FF] text-[#026AA2] flex items-center justify-center">
            <MapPin className="w-4 h-4" />
          </div>
        </div> */}
      </div>

      {/* 3. Ghi chú hiệu lực Server Contract (Policy Timing) */}
      <div className="p-3 bg-[#FAFBFB] border border-[#E9ECEA] rounded-xl text-xs text-[#55605C] flex items-start gap-2">
        <Info className="w-4 h-4 text-[#727B77] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Lưu ý hiệu lực:</strong> Thay đổi chỉ áp dụng cho các phiên
          bàn mới sau khi lưu. Các bàn đang phục vụ vẫn sử dụng quy trình cũ cho
          đến khi kết thúc phiên.
        </p>
      </div>

      {/* 4. MODAL XÁC NHẬN RỦI RO KHI CHUYỂN TỪ PIN SANG QR NHANH */}
      {showRiskModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-dialog-backdrop-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="risk-dialog-title"
          onClick={() => !isSubmitting && setShowRiskModal(false)}
        >
          <form
            onSubmit={handleConfirmRiskModal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-xl border border-[#E9ECEA] space-y-4 animate-dialog-card-in"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEF6EE] text-[#B54708] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3
                  id="risk-dialog-title"
                  className="text-sm font-bold text-[#1D2522]"
                >
                  Xác nhận bật Quét QR và đặt món nhanh
                </h3>
                <p className="text-xs text-[#727B77]">Dịp Tết / Giờ cao điểm</p>
              </div>
            </div>

            <div className="p-3.5 bg-[#FEF6EE] border border-[#F9DBAF] rounded-2xl text-xs text-[#8A4D00] space-y-2">
              <p className="font-semibold text-[#B54708]">
                Mã QR tại bàn là mã cố định dán sẵn:
              </p>
              <ul className="list-disc list-inside space-y-1 text-[#8A4D00] pl-1 leading-relaxed">
                <li>
                  Người chụp lại ảnh mã QR có thể thử gửi đơn từ xa mà không
                  ngồi tại quán.
                </li>
                <li>
                  Hệ thống áp dụng <strong>Exclusive Session</strong>: Chỉ đơn
                  đầu tiên thành công mới khóa bàn.
                </li>
                <li>
                  Chủ quán cần theo dõi các đơn hàng mới trên màn hình để kịp
                  thời phát hiện đơn lạ.
                </li>
              </ul>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="risk-reason-input"
                className="block text-xs font-semibold text-[#1D2522]"
              >
                Lý do chuyển chế độ (Bắt buộc, 5–500 ký tự)
              </label>
              <input
                id="risk-reason-input"
                type="text"
                value={riskReason}
                onChange={(e) => setRiskReason(e.target.value)}
                maxLength={500}
                required
                className="w-full px-3 py-2 rounded-xl border border-[#E9ECEA] bg-white text-xs text-[#1D2522] focus:outline-none focus:ring-2 focus:ring-[#35977D]"
                placeholder="Ví dụ: Giờ cao điểm phục vụ Tết, đông khách không kịp cấp mã PIN"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FAFBFB] border border-[#E9ECEA] cursor-pointer hover:bg-[#F2F4F3] transition-colors">
              <input
                type="checkbox"
                checked={riskAcknowledged}
                onChange={(e) => setRiskAcknowledged(e.target.checked)}
                className="mt-0.5 rounded text-[#1D725E] focus:ring-[#1D725E]"
              />
              <span className="text-xs text-[#55605C] leading-relaxed">
                Tôi xác nhận đã hiểu rõ rủi ro đặt món từ xa với mã QR cố định
                và đồng ý kích hoạt chế độ Đặt món nhanh cho quán.
              </span>
            </label>

            {modalError && (
              <div className="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowRiskModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#F1F3F2] hover:bg-[#E9ECEA] text-[#55605C] transition-colors"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  !riskAcknowledged ||
                  riskReason.trim().length < 5
                }
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#1D725E] hover:bg-[#165B4B] text-white flex items-center gap-1.5 transition-colors shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Xác nhận bật QR Nhanh</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
