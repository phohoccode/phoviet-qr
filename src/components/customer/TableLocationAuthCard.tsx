"use client";

import React from "react";
import {
  MapPin,
  Loader2,
  AlertCircle,
  KeyRound,
  RefreshCw,
} from "lucide-react";

export interface TableLocationAuthCardProps {
  tableLabel: string;
  isLocating?: boolean;
  errorMessage?: string | null;
  onRequestLocation: () => void;
  onFallbackPin: () => void;
  className?: string;
}

/**
 * TableLocationAuthCard — UI xác thực vị trí GPS khi quét QR nhanh (QR_QUICK_WITH_LOCATION).
 * Hỗ trợ các trạng thái:
 * - Yêu cầu cấp quyền vị trí trình duyệt (allow/deny/timeout)
 * - Giải thích rõ ràng vị trí GPS chỉ mang tính hỗ trợ xác minh tại bàn, không cam kết tuyệt đối.
 * - Cho phép chuyển sang nhập mã PIN 6 số hoặc nhờ quán hỗ trợ, không dẫn tới ngõ cụt (dead end).
 */
export const TableLocationAuthCard: React.FC<TableLocationAuthCardProps> = ({
  tableLabel,
  isLocating = false,
  errorMessage = null,
  onRequestLocation,
  onFallbackPin,
  className = "",
}) => {
  return (
    <div
      className={`p-4 rounded-2xl bg-white border border-[#E9ECEA] shadow-xs space-y-3.5 animate-dialog-card-in ${className}`}
      role="region"
      aria-label={`Xác thực vị trí ${tableLabel}`}
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0 shadow-2xs">
          <MapPin className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-bold text-[#1D2522]">
            {tableLabel} · Xác nhận vị trí tại quán
          </h3>
          <p className="text-xs text-[#727B77] mt-0.5 leading-relaxed">
            Vui lòng cho phép xác định vị trí tại quán để bắt đầu gọi món.
          </p>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          aria-live="polite"
          className="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] flex items-start gap-2.5 text-xs text-[#912018] animate-dialog-card-in"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex-1 leading-relaxed">{errorMessage}</div>
        </div>
      )}

      <div className="space-y-2 pt-0.5">
        <button
          type="button"
          disabled={isLocating}
          onClick={onRequestLocation}
          className="w-full h-11 rounded-xl text-xs sm:text-sm font-bold bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white flex items-center justify-center gap-2 shadow-xs transition-all disabled:opacity-50"
        >
          {isLocating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Đang kiểm tra vị trí...</span>
            </>
          ) : (
            <>
              {errorMessage ? (
                <>
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  <span>Thử lại vị trí</span>
                </>
              ) : (
                <>
                  <MapPin className="w-4 h-4" aria-hidden="true" />
                  <span>Xác nhận vị trí</span>
                </>
              )}
            </>
          )}
        </button>

        <button
          type="button"
          disabled={isLocating}
          onClick={onFallbackPin}
          className="w-full h-10 rounded-xl text-xs font-semibold text-[#1D725E] bg-[#E8F4F0]/60 hover:bg-[#E8F4F0] border border-[#C6E7DC] flex items-center justify-center gap-1.5 transition-colors"
        >
          <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Hoặc nhập mã PIN bàn</span>
        </button>
      </div>

      <p className="text-[11px] text-[#A0A8A5] text-center leading-relaxed">
        * Vị trí chỉ dùng một lần để xác nhận bạn đang ở quán và không được lưu
        lại.
      </p>
    </div>
  );
};
