"use client";

import React from "react";
import { useTableOrderingMode } from "./use-table-ordering-mode";
import {
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Info,
} from "lucide-react";
import type { TableEntryMode, OrderingSettingsView } from "@contracts";
import { SettingsSection } from "./SettingsFlatLayout";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import { useAnimatedDialogClose } from "@/hooks/use-animated-dialog-close";
import { Input } from "@/components/ui";

export interface TableOrderingModeCardProps {
  /** Supplied by the dashboard; null means it owns the read but has no snapshot. */
  ordering?: OrderingSettingsView | null;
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

/**
 * TableOrderingModeCard — Cài đặt quy trình nhận đơn tại bàn (Modern Flat UI).
 * - Flat layout: loại bỏ card bao bọc ngoài, loại bỏ viền bóng nặng nề.
 * - Giữ vững quy trình an toàn: PIN_REQUIRED, QR_QUICK, và Risk Modal 5-500 ký tự.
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
  const {
    currentMode,
    isSubmitting,
    statusFeedback,
    setStatusFeedback,
    showRiskModal,
    setShowRiskModal,
    riskReason,
    setRiskReason,
    riskAcknowledged,
    setRiskAcknowledged,
    modalError,
    handleSelectMode,
    handleConfirmRiskModal,
  } = useTableOrderingMode({
    ordering,
    initialMode,
    initialVersion,
    locationPolicy: initialLocationPolicy,
    onModeUpdated,
  });

  useScrollLock(showRiskModal);

  const {
    isClosing: isRiskModalClosing,
    handleAnimatedClose: handleCloseRiskModal,
  } = useAnimatedDialogClose(() => setShowRiskModal(false));

  return (
    <SettingsSection
      id="table-ordering-mode-heading"
      title={
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm sm:text-base font-bold text-slate-900">
            Quy trình đặt món tại bàn
          </span>
          <span
            className={`text-xs whitespace-nowrap font-medium px-2.5 py-1 rounded-lg border-0 ${
              currentMode === "PIN_REQUIRED"
                ? "bg-slate-100 text-slate-600"
                : "bg-emerald-500/10 text-[#35977D]"
            }`}
          >
            {currentMode === "PIN_REQUIRED" ? "Mã PIN 6 số" : "QR Đặt nhanh"}
          </span>
        </div>
      }
      description="Chọn cách khách vào thực đơn khi quét mã QR bàn. Dịp lễ Tết hoặc giờ cao điểm có thể bật đặt nhanh để giảm tải phục vụ."
      className={className}
    >
      {/* Cảnh báo khi Dine-in đang bị tạm dừng */}
      {!isDineInAccepting && (
        <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed">
            <span className="font-bold text-amber-700">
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
          className={`mb-4 p-3 rounded-xl border text-xs flex items-center justify-between gap-2.5 ${
            statusFeedback.type === "success"
              ? "bg-emerald-500/10 border-0 text-[#35977D]"
              : statusFeedback.type === "error"
                ? "bg-rose-50 border-rose-200 text-rose-600"
                : "bg-amber-50 border-amber-200 text-amber-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {statusFeedback.type === "success" && (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#35977D]" />
            )}
            {statusFeedback.type === "error" && (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            )}
            {statusFeedback.type === "warning" && (
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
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

      {/* LỰA CHỌN QUY TRÌNH PHẲNG */}
      <div className="space-y-3">
        {/* LỰA CHỌN 1: MÃ PIN 6 SỐ */}
        <label
          onClick={() => handleSelectMode("PIN_REQUIRED")}
          className={`block p-3.5 rounded-xl border cursor-pointer transition-all select-none ${
            currentMode === "PIN_REQUIRED"
              ? "border-[#35977D] bg-[#E8F4F0]/50"
              : "border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50"
          }`}
        >
          <div className="flex items-start gap-3">
            <input
              type="radio"
              name="tableEntryMode"
              id="mode-pin-required"
              checked={currentMode === "PIN_REQUIRED"}
              onChange={() => handleSelectMode("PIN_REQUIRED")}
              disabled={isSubmitting}
              className="qr-radio"
            />
            <div className="flex-1 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-bold text-slate-900">
                  1. Yêu cầu mã PIN 6 số (Khuyên dùng ngày thường)
                </span>
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border-0">
                  An toàn cao
                </span>
                {currentMode === "PIN_REQUIRED" && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#35977D] text-white">
                    Đang áp dụng
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Khách quét mã QR tại bàn bắt buộc nhập mã PIN 6 số do nhân viên
                quán cung cấp trước khi có thể xem thực đơn và đặt món. Giúp
                kiểm soát chính xác khách ngồi đúng bàn.
              </p>
            </div>
          </div>
        </label>

        {/* LỰA CHỌN 2: QR ĐẶT NHANH */}
        <label
          onClick={() => handleSelectMode("QR_QUICK")}
          className={`block p-3.5 rounded-xl border cursor-pointer transition-all select-none ${
            currentMode === "QR_QUICK"
              ? "border-[#35977D] bg-[#E8F4F0]/50"
              : "border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50"
          }`}
        >
          <div className="flex items-start gap-3">
            <input
              type="radio"
              name="tableEntryMode"
              id="mode-qr-quick"
              checked={currentMode === "QR_QUICK"}
              onChange={() => handleSelectMode("QR_QUICK")}
              disabled={isSubmitting}
              className="qr-radio"
            />
            <div className="flex-1 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-bold text-slate-900">
                  2. Quét QR và đặt món nhanh (Thích hợp giờ cao điểm / Tết)
                </span>
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-emerald-500/10 text-[#35977D] border-0">
                  0 PIN · Đặt nhanh
                </span>
                {currentMode === "QR_QUICK" && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#35977D] text-white">
                    Đang áp dụng
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Khách quét QR để xem thực đơn và đặt món, không cần PIN. Bàn
                được khóa cho thiết bị đặt đơn đầu tiên, ngăn đặt trùng và bảo
                vệ thông tin riêng tư.
              </p>

              {/* CẢNH BÁO RỦI RO NGẮN */}
              <div className="pt-2 text-[11px] text-amber-800 flex items-start gap-1.5">
                <span className="leading-relaxed">
                  <strong>Lưu ý rủi ro:</strong> Mã QR tại bàn là mã cố định.
                  Người có ảnh QR có thể thử đặt món từ xa. Hãy theo dõi các đơn
                  bất thường trên màn hình đơn hàng.
                </span>
              </div>
            </div>
          </div>
        </label>
      </div>

      {/* Ghi chú hiệu lực Server Contract */}
      <div className="pt-2 text-[11px] text-slate-500 flex items-start gap-1.5 leading-relaxed">
        <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
        <span>
          <strong className="text-slate-700">Lưu ý hiệu lực:</strong> Thay đổi
          chỉ áp dụng cho các phiên bàn mới sau khi lưu. Các bàn đang phục vụ
          vẫn sử dụng quy trình cũ cho đến khi kết thúc phiên.
        </span>
      </div>

      {/* MODAL XÁC NHẬN RỦI RO KHI CHUYỂN TỪ PIN SANG QR NHANH */}
      {showRiskModal && (
        <div
          className={`fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto ${
            isRiskModalClosing
              ? "animate-dialog-backdrop-out"
              : "animate-dialog-backdrop-in"
          }`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="risk-dialog-title"
          onClick={() => !isSubmitting && handleCloseRiskModal()}
        >
          <form
            onSubmit={handleConfirmRiskModal}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md bg-white rounded-2xl p-5 sm:p-6 shadow-lg border border-slate-200 space-y-4 my-auto max-h-[calc(100dvh-1.5rem)] ${
              isRiskModalClosing
                ? "animate-dialog-card-out"
                : "animate-dialog-card-in"
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3
                  id="risk-dialog-title"
                  className="text-sm font-bold text-slate-900"
                >
                  Xác nhận bật Quét QR và đặt món nhanh
                </h3>
                <p className="text-xs text-slate-500">Dịp Tết / Giờ cao điểm</p>
              </div>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 space-y-1.5">
              <p className="font-semibold text-amber-700">
                Mã QR tại bàn là mã cố định dán sẵn:
              </p>
              <ul className="list-disc list-inside space-y-1 text-amber-800 pl-1 leading-relaxed">
                <li>
                  Người chụp lại ảnh mã QR có thể thử gửi đơn từ xa mà không
                  ngồi tại quán.
                </li>
                <li>
                  Bàn sẽ được giữ cho thiết bị đầu tiên đặt món thành công, giúp
                  tránh nhiều người cùng gọi nhầm món.
                </li>
                <li>
                  Chủ quán cần theo dõi các đơn hàng mới trên màn hình để kịp
                  thời phát hiện đơn lạ.
                </li>
              </ul>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="risk-reason-input"
                className="block text-xs font-semibold text-slate-900"
              >
                Lý do chuyển chế độ (Bắt buộc, 5–500 ký tự)
              </label>
              <Input
                id="risk-reason-input"
                type="text"
                value={riskReason}
                onChange={(e) => setRiskReason(e.target.value)}
                maxLength={500}
                required
                placeholder="Ví dụ: Giờ cao điểm phục vụ Tết, đông khách không kịp cấp mã PIN"
              />
            </div>

            <label
              className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer select-none transition-colors ${
                riskAcknowledged
                  ? "bg-[#E8F4F0]/50 border-[#35977D]"
                  : "bg-white border-slate-200/80 hover:bg-slate-50 hover:border-slate-300"
              }`}
            >
              <input
                type="checkbox"
                checked={riskAcknowledged}
                onChange={(e) => setRiskAcknowledged(e.target.checked)}
                className="qr-checkbox mt-0.5"
              />
              <span className="text-xs text-slate-600 leading-relaxed">
                Tôi xác nhận đã hiểu rõ rủi ro đặt món từ xa với mã QR cố định
                và đồng ý kích hoạt chế độ Đặt món nhanh cho quán.
              </span>
            </label>

            {modalError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-600 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleCloseRiskModal}
                className="h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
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
                className="h-11 px-5 rounded-xl text-sm font-semibold bg-[#35977D] hover:bg-[#2B836B] text-white shadow-none flex items-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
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
    </SettingsSection>
  );
};
