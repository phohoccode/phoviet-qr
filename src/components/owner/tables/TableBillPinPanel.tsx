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
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">
                Mã xác nhận bàn (PIN)
              </span>
              {revealedPin && (
                <span className="text-[11px] font-semibold text-[#1B6B56] bg-[#E8F5F0] px-2 py-0.5 rounded-md">
                  Đang hiển thị
                </span>
              )}
            </div>

            {revealError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-600 flex items-center gap-2">
                <AlertCircle
                  className="w-4 h-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{revealError}</span>
              </div>
            )}

            {revealedPin === null ? (
              <div className="text-center py-3 space-y-3">
                <p className="text-xs text-slate-500">
                  Chỉ hiển thị khi chủ quán chủ động bấm xem lại.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleRevealPin}
                    disabled={isRevealing || isCheckoutPending}
                    className="h-10 px-4 rounded-xl bg-white border border-slate-200 hover:border-[#1B6B56] text-xs font-bold text-[#1B6B56] inline-flex items-center gap-2 shadow-2xs transition-all disabled:opacity-60"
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
                    className="h-10 px-4 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-xs font-semibold text-rose-600 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    title="Tạo mã PIN mới (không gia hạn phiên)"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Tạo PIN mới</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 italic pt-1 leading-tight">
                  * Lưu ý: Đổi PIN chỉ cấp mã số mới cho khách, không
                  gia hạn thời hạn của phiên bàn.
                </p>
              </div>
            ) : (
              <div className="space-y-3 text-center pt-1">
                <div className="p-3 bg-white rounded-xl border-2 border-dashed border-[#1B6B56]">
                  <div className="text-3xl sm:text-4xl font-mono font-bold text-slate-900 tracking-widest tabular-nums select-all">
                    {formatTablePin(revealedPin)}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    PIN dùng cho phiên bàn hiện tại. Không đăng công
                    khai mã.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyPin}
                    className="h-9 px-3.5 rounded-xl bg-white border border-slate-200 hover:border-[#1B6B56] text-xs font-semibold text-slate-900 flex items-center gap-1.5 transition-colors shadow-2xs"
                  >
                    {copiedPin ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#1B6B56]" />
                        <span className="text-[#1B6B56] font-bold">
                          Đã chép!
                        </span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-500" />
                        <span>Sao chép PIN</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onHidePin}
                    className="h-9 px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-500 flex items-center gap-1.5 transition-colors"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Ẩn PIN</span>
                  </button>

                  <button
                    type="button"
                    onClick={onRequestPinRotation}
                    disabled={isCheckoutPending}
                    className="h-9 px-3.5 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-xs font-semibold text-rose-600 flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    title="Tạo mã PIN mới (không gia hạn phiên)"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Tạo PIN mới</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 italic pt-1 leading-tight">
                  * Lưu ý: Đổi PIN chỉ cấp mã số mới cho khách, không
                  gia hạn thời hạn của phiên bàn.
                </p>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="p-8 text-center text-xs text-slate-500 bg-white rounded-2xl border border-slate-200">
          Bàn hiện đang trống. Hãy mở phiên bàn để nhận mã PIN.
        </div>
      )}

      {/* Đường dẫn mã QR của bàn */}
      {qrCode && (
        <div className="p-3.5 bg-white rounded-2xl border border-slate-200 flex items-center justify-between gap-3 text-xs shadow-2xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <QrCode className="w-4 h-4 text-[#1B6B56] shrink-0" />
            <span className="font-mono text-slate-900 truncate">
              {qrCode.path}
            </span>
          </div>
          <a
            href={qrCode.path}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-900 flex items-center gap-1.5 transition-colors"
          >
            <span className="whitespace-nowrap">Xem QR</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}
    </div>
  );
}
