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

  return (
    <SettingsSection
      id="table-ordering-mode-heading"
      title={
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm sm:text-base font-bold text-[#1D2522]">
            Quy trình đặt món tại bàn
          </span>
          <span
            className={`text-[10px] whitespace-nowrap font-semibold px-2.5 py-0.5 rounded-full border ${
              currentMode === "PIN_REQUIRED"
                ? "bg-[#F1F3F2] text-[#55605C] border-[#E9ECEA]"
                : "bg-[#E8F4F0] text-[#1D725E] border-[#C6E7DC]"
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
        <div className="mb-4 p-3 rounded-xl bg-[#FEF6EE] border border-[#F9DBAF] text-xs text-[#8A4D00] flex items-start gap-2.5">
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
          className={`mb-4 p-3 rounded-xl border text-xs flex items-center justify-between gap-2.5 ${
            statusFeedback.type === "success"
              ? "bg-[#E8F4F0] border-[#C6E7DC] text-[#1D725E]"
              : statusFeedback.type === "error"
                ? "bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]"
                : "bg-[#FEF6EE] border-[#F9DBAF] text-[#8A4D00]"
          }`}
        >
          <div className="flex items-center gap-2">
            {statusFeedback.type === "success" && (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#1D725E]" />
            )}
            {statusFeedback.type === "error" && (
              <AlertCircle className="w-4 h-4 shrink-0 text-[#B42318]" />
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

      {/* LỰA CHỌN QUY TRÌNH PHẲNG */}
      <div className="space-y-3">
        {/* LỰA CHỌN 1: MÃ PIN 6 SỐ */}
        <label
          onClick={() => handleSelectMode("PIN_REQUIRED")}
          className={`block p-3.5 rounded-xl border cursor-pointer transition-all select-none ${
            currentMode === "PIN_REQUIRED"
              ? "border-[#1D725E] bg-[#E8F4F0]/30 ring-1 ring-[#1D725E]"
              : "border-[#E9ECEA] bg-white hover:border-[#C6E7DC] hover:bg-[#FAFBFB]"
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
                <span className="text-xs sm:text-sm font-bold text-[#1D2522]">
                  1. Yêu cầu mã PIN 6 số (Khuyên dùng ngày thường)
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#E8F4F0] text-[#1D725E] border border-[#C6E7DC]">
                  An toàn cao
                </span>
                {currentMode === "PIN_REQUIRED" && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#1D725E] text-white">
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
          </div>
        </label>

        {/* LỰA CHỌN 2: QR ĐẶT NHANH */}
        <label
          onClick={() => handleSelectMode("QR_QUICK")}
          className={`block p-3.5 rounded-xl border cursor-pointer transition-all select-none ${
            currentMode === "QR_QUICK"
              ? "border-[#1D725E] bg-[#E8F4F0]/30 ring-1 ring-[#1D725E]"
              : "border-[#E9ECEA] bg-white hover:border-[#C6E7DC] hover:bg-[#FAFBFB]"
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
                <span className="text-xs sm:text-sm font-bold text-[#1D2522]">
                  2. Quét QR và đặt món nhanh (Thích hợp giờ cao điểm / Tết)
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#ECFDF3] text-[#027A48] border border-[#ABEFC6]">
                  0 PIN · Đặt nhanh
                </span>
                {currentMode === "QR_QUICK" && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#1D725E] text-white">
                    Đang áp dụng
                  </span>
                )}
              </div>
              <p className="text-xs text-[#55605C] leading-relaxed">
                Khách quét QR để xem thực đơn và đặt món, không cần PIN. Bàn
                được khóa cho thiết bị đặt đơn đầu tiên, ngăn đặt trùng và bảo
                vệ thông tin riêng tư.
              </p>

              {/* CẢNH BÁO RỦI RO NGẮN */}
              <div className="pt-2 text-[11px] text-[#8A4D00] flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-[#B54708] shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  <strong>Lưu ý rủi ro:</strong> Mã QR tại bàn là mã cố định. Người
                  có ảnh QR có thể thử đặt món từ xa. Hãy theo dõi các đơn bất
                  thường trên màn hình đơn hàng.
                </span>
              </div>
            </div>
          </div>
        </label>
      </div>

      {/* Ghi chú hiệu lực Server Contract */}
      <div className="pt-2 text-[11px] text-[#727B77] flex items-start gap-1.5 leading-relaxed">
        <Info className="w-3.5 h-3.5 text-[#A0A8A5] shrink-0 mt-0.5" />
        <span>
          <strong className="text-[#55605C]">Lưu ý hiệu lực:</strong> Thay đổi
          chỉ áp dụng cho các phiên bàn mới sau khi lưu. Các bàn đang phục vụ vẫn
          sử dụng quy trình cũ cho đến khi kết thúc phiên.
        </span>
      </div>

      {/* MODAL XÁC NHẬN RỦI RO KHI CHUYỂN TỪ PIN SANG QR NHANH */}
      {showRiskModal && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-dialog-backdrop-in overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="risk-dialog-title"
          onClick={() => !isSubmitting && setShowRiskModal(false)}
        >
          <form
            onSubmit={handleConfirmRiskModal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl p-5 sm:p-6 shadow-lg border border-[#E9ECEA] space-y-4 animate-dialog-card-in my-auto max-h-[calc(100dvh-1.5rem)]"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#FEF6EE] text-[#B54708] flex items-center justify-center shrink-0">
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

            <div className="p-3 bg-[#FEF6EE] border border-[#F9DBAF] rounded-xl text-xs text-[#8A4D00] space-y-1.5">
              <p className="font-semibold text-[#B54708]">
                Mã QR tại bàn là mã cố định dán sẵn:
              </p>
              <ul className="list-disc list-inside space-y-1 text-[#8A4D00] pl-1 leading-relaxed">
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
                className="w-full h-9 px-3 rounded-lg border border-[#E9ECEA] bg-[#F7F8F7] text-xs text-[#1D2522] focus:outline-none focus:border-[#35977D] focus:bg-white focus:ring-2 focus:ring-[#35977D]/20 transition-all"
                placeholder="Ví dụ: Giờ cao điểm phục vụ Tết, đông khách không kịp cấp mã PIN"
              />
            </div>

            <label
              className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer select-none transition-colors ${
                riskAcknowledged
                  ? "bg-[#E8F4F0]/60 border-[#35977D]"
                  : "bg-white border-[#E9ECEA] hover:bg-[#FAFBFB]"
              }`}
            >
              <input
                type="checkbox"
                checked={riskAcknowledged}
                onChange={(e) => setRiskAcknowledged(e.target.checked)}
                className="qr-checkbox mt-0.5"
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
                className="h-9 px-3.5 rounded-lg text-xs font-semibold bg-[#F1F3F2] hover:bg-[#E9ECEA] text-[#55605C] transition-colors cursor-pointer"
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
                className="h-9 px-4 rounded-lg text-xs font-semibold bg-[#1D725E] hover:bg-[#165B4B] text-white flex items-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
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
