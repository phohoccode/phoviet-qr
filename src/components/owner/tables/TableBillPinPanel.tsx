import {
  AlertCircle, Check, Copy, ExternalLink, Eye, EyeOff, Loader2, QrCode, RotateCcw,
} from "lucide-react";
import type { OwnerTableBillSettlementProps } from "./billing-types";
import { formatTablePin } from "./table-pin-format";
import { Badge } from "@/components/ui";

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
    <div className="bg-white divide-y divide-slate-200/80">
      {isOccupied ? (
        <div className="px-4 py-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900">
              Mã xác nhận bàn (PIN)
            </span>
            {revealedPin && (
              <Badge variant="brand" size="sm">
                Đang hiển thị
              </Badge>
            )}
          </div>

          {revealError && (
            <div className="p-2.5 rounded-xl bg-rose-50 text-xs text-rose-600 flex items-center gap-2">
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
                Bấm &ldquo;Hiện PIN&rdquo; để xem lại mã số của bàn.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleRevealPin}
                  disabled={isRevealing || isCheckoutPending}
                  className="h-10 px-4 rounded-xl bg-[#E8F4F0] hover:bg-[#D5ECE4] text-xs font-bold text-[#1D725E] inline-flex items-center gap-2 transition-colors disabled:opacity-60"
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
                * Lưu ý: Đổi PIN không gia hạn thời gian mở bàn.
              </p>
            </div>
          ) : (
            <div className="space-y-3 text-center pt-1">
              <div className="p-3 bg-[#F7F8F7] rounded-xl border-2 border-dashed border-[#35977D]">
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
                  className="h-9 px-3.5 rounded-xl bg-[#F7F8F7] hover:bg-[#E8F4F0] text-xs font-semibold text-slate-900 flex items-center gap-1.5 transition-colors"
                >
                  {copiedPin ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#35977D]" />
                      <span className="text-[#35977D] font-bold">
                        Đã chép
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
                  className="h-9 px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 flex items-center gap-1.5 transition-colors"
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
                * Lưu ý: Đổi PIN không gia hạn thời gian mở bàn.
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="px-4 py-10 text-center text-xs text-slate-500 bg-white">
          Bàn đang trống. Hãy mở bàn để nhận mã PIN.
        </div>
      )}

      {/* Đường dẫn mã QR của bàn */}
      {qrCode && (
        <div className="px-4 py-3.5 bg-white flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <QrCode className="w-4 h-4 text-[#35977D] shrink-0" />
            <span className="font-mono text-slate-900 truncate">
              {qrCode.path}
            </span>
          </div>
          <a
            href={qrCode.path}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 h-9 rounded-xl bg-[#F7F8F7] hover:bg-[#E8F4F0] text-xs font-semibold text-slate-900 flex items-center gap-1.5 transition-colors shrink-0"
          >
            <span className="whitespace-nowrap">Xem QR</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}
    </div>
  );
}
