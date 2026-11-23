import {
  AlertCircle, Check, Copy, ExternalLink, Eye, EyeOff, Loader2, QrCode, RotateCcw,
} from "lucide-react";
import type { OwnerTableBillSettlementProps } from "./billing-types";
import { formatTablePin } from "./table-pin-format";

interface TableBillPinPanelProps {
  isOccupied: boolean;
  isCheckoutPending: boolean;
  revealedPin: string | null;
  isRevealing: boolean;
  revealError: string | null;
  copiedPin: boolean;
  qrCode: OwnerTableBillSettlementProps["qrCode"];
  handleRevealPin: () => void;
  handleCopyPin: () => void;
  onHidePin: () => void;
  onRequestPinRotation: () => void;
}

export function TableBillPinPanel({
  isOccupied,
  isCheckoutPending,
  revealedPin,
  isRevealing,
  revealError,
  copiedPin,
  qrCode,
  handleRevealPin,
  handleCopyPin,
  onHidePin,
  onRequestPinRotation,
}: TableBillPinPanelProps) {
  return (
    <div className="space-y-4">
      {isOccupied ? (
        <>
          <div className="p-4 bg-[#F7F8F7] rounded-2xl border border-[#E9ECEA] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#1D2522]">
                Mã xác nhận bàn (PIN)
              </span>
              {revealedPin && (
                <span className="text-[11px] font-semibold text-[#1D725E] bg-[#E8F4F0] px-2 py-0.5 rounded-md">
                  Đang hiển thị
                </span>
              )}
            </div>

            {revealError && (
              <div className="p-2.5 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#912018] flex items-center gap-2">
                <AlertCircle
                  className="w-4 h-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{revealError}</span>
              </div>
            )}

            {revealedPin === null ? (
              <div className="text-center py-3 space-y-3">
                <p className="text-xs text-[#727B77]">
                  Chỉ hiển thị khi chủ quán chủ động bấm xem lại.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleRevealPin}
                    disabled={isRevealing || isCheckoutPending}
                    className="h-10 px-4 rounded-xl bg-white border border-[#E9ECEA] hover:border-[#35977D] text-xs font-bold text-[#1D725E] inline-flex items-center gap-2 shadow-2xs transition-all disabled:opacity-60"
                  >
                    {isRevealing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Đang tải PIN...</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Hiện PIN</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onRequestPinRotation}
                    disabled={isCheckoutPending}
                    className="h-10 px-4 rounded-xl bg-white border border-[#FECDCA] hover:bg-[#FEF3F2] text-xs font-semibold text-[#B42318] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    title="Tạo mã PIN mới (không gia hạn phiên)"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Tạo PIN mới</span>
                  </button>
                </div>
                <p className="text-[11px] text-[#727B77] italic pt-1 leading-tight">
                  * Lưu ý: Đổi PIN chỉ cấp mã số mới cho khách, không
                  gia hạn thời hạn của phiên bàn.
                </p>
              </div>
            ) : (
              <div className="space-y-3 text-center pt-1">
                <div className="p-3 bg-white rounded-xl border-2 border-dashed border-[#35977D]">
                  <div className="text-3xl sm:text-4xl font-mono font-bold text-[#1D2522] tracking-widest tabular-nums select-all">
                    {formatTablePin(revealedPin)}
                  </div>
                  <p className="text-[11px] text-[#727B77] mt-1">
                    PIN dùng cho phiên bàn hiện tại. Không đăng công
                    khai mã.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyPin}
                    className="h-9 px-3.5 rounded-xl bg-white border border-[#E9ECEA] hover:border-[#35977D] text-xs font-semibold text-[#1D2522] flex items-center gap-1.5 transition-colors shadow-2xs"
                  >
                    {copiedPin ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#1D725E]" />
                        <span className="text-[#1D725E] font-bold">
                          Đã chép!
                        </span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#727B77]" />
                        <span>Sao chép PIN</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onHidePin}
                    className="h-9 px-3.5 rounded-xl bg-white border border-[#E9ECEA] hover:bg-[#F7F8F7] text-xs font-semibold text-[#727B77] flex items-center gap-1.5 transition-colors"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Ẩn PIN</span>
                  </button>

                  <button
                    type="button"
                    onClick={onRequestPinRotation}
                    disabled={isCheckoutPending}
                    className="h-9 px-3.5 rounded-xl bg-white border border-[#FECDCA] hover:bg-[#FEF3F2] text-xs font-semibold text-[#B42318] flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    title="Tạo mã PIN mới (không gia hạn phiên)"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Tạo PIN mới</span>
                  </button>
                </div>
                <p className="text-[11px] text-[#727B77] italic pt-1 leading-tight">
                  * Lưu ý: Đổi PIN chỉ cấp mã số mới cho khách, không
                  gia hạn thời hạn của phiên bàn.
                </p>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="p-8 text-center text-xs text-[#727B77] bg-white rounded-2xl border border-[#E9ECEA]">
          Bàn hiện đang trống. Hãy mở phiên bàn để nhận mã PIN.
        </div>
      )}

      {/* Đường dẫn mã QR của bàn */}
      {qrCode && (
        <div className="p-3.5 bg-white rounded-2xl border border-[#E9ECEA] flex items-center justify-between gap-3 text-xs shadow-2xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <QrCode className="w-4 h-4 text-[#1D725E] shrink-0" />
            <span className="font-mono text-[#1D2522] truncate">
              {qrCode.path}
            </span>
          </div>
          <a
            href={qrCode.path}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 h-8 rounded-xl bg-[#F7F8F7] hover:bg-[#E9ECEA] text-xs font-semibold text-[#1D2522] flex items-center gap-1.5 transition-colors"
          >
            <span className="whitespace-nowrap">Xem QR</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}
    </div>
  );
}
