import React, { useState } from "react";
import { useTableQr } from "./use-table-qr";
import { useQrOutput } from "../qr/use-qr-output";
import { useAnimatedDialogClose } from "../use-animated-dialog-close";
import {
  X,
  Download,
  Printer,
  ExternalLink,
  RefreshCw,
  AlertTriangle,
  ShieldAlert,
  Loader2,
  ChevronDown,
  QrCode,
} from "lucide-react";
import type { OwnerTable, OwnerQrCode } from "@/types/contracts/table-qr";
import { QrCodeView } from "../qr/QrCodeView";
import { PrintQrVoucher } from "../qr/PrintQrVoucher";
import { useScrollLock } from "@/hooks/use-scroll-lock";
export interface TableQrModalProps {
  table: OwnerTable;
  qrCode?: OwnerQrCode | null;
  storeName?: string;
  isOpen: boolean;
  onClose: () => void;
  onQrRotated?: (newQr: OwnerQrCode) => void;
}

/**
 * TableQrModal — Dialog xem, tải, in và quản lý vòng đời QR của một bàn.
 * - Sử dụng publicUrl trực tiếp do server trả về (chuẩn P2-C04), không tự ghép browser origin hay ID bàn.
 * - Giữ nguyên requestId qua các lần retry để bảo đảm tính idempotent replay (UI-02).
 * - Hỗ trợ tải file SVG vector sắc nét hoặc PNG 1024px chất lượng cao.
 * - Hỗ trợ in phiếu dán bàn chuẩn A6/A7 cách ly qua print stylesheet.
 * - Đổi mã QR (rotate) an toàn qua POST /api/owner/qr-codes/:id/rotate với confirm:true và expectedUpdatedAt.
 * - Chặn tuyệt đối khi bàn có phiên open hoặc checkout_pending.
 */
export const TableQrModal: React.FC<TableQrModalProps> = ({
  table,
  qrCode: initialQrCode,
  storeName = "PHỞ VIỆT QR",
  isOpen,
  onClose,
  onQrRotated,
}) => {
  useScrollLock(isOpen);

  const { isClosing, handleAnimatedClose } = useAnimatedDialogClose(onClose);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const {
    currentQr,
    isRotating,
    rotateError,
    showRotateConfirm,
    setShowRotateConfirm,
    justRotated,
    isValidPublicUrl,
    fullPublicUrl,
    hasActiveSession,
    handleRotateQr,
  } = useTableQr({
    table,
    qrCode: initialQrCode,
    isOpen,
    onClose,
    onQrRotated,
  });
  const { isPrinting, handleDownloadSvg, handleDownloadPng, handlePrint } =
    useQrOutput(fullPublicUrl, `QR_${table.label.replace(/\s+/g, "_")}`);

  if (!isOpen) return null;

  return (
    <>
      {/* VÙNG IN RIÊNG BIỆT CỦA BÀN (@media print) */}
      <div className="hidden print:block">
        <PrintQrVoucher
          type="table"
          storeName={storeName}
          title={table.label}
          publicUrl={fullPublicUrl}
          subtitle="Quét mã xem thực đơn và gọi món trực tiếp"
        />
      </div>

      {/* DIALOG CHÍNH TRÊN MÀN HÌNH */}
      <div
        className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs print:hidden overflow-y-auto ${
          isClosing
            ? "animate-dialog-backdrop-out"
            : "animate-dialog-backdrop-in"
        }`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="qr-dialog-title"
        onClick={handleAnimatedClose}
      >
        <div
          className={`w-full max-w-md bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-2xl flex flex-col max-h-[calc(100dvh-1.5rem)] my-auto overflow-hidden ${
            isClosing ? "animate-dialog-card-out" : "animate-dialog-card-in"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-4 py-3.5 md:px-5 md:py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider bg-slate-100 px-2.5 py-1 rounded-lg border-0">
                  {storeName}
                </span>
                <span
                  className={`text-xs font-medium leading-none whitespace-nowrap px-2.5 py-1 rounded-lg border-0 ${
                    currentQr?.active !== false
                      ? "bg-emerald-500/10 text-emerald-700"
                      : "bg-rose-500/10 text-rose-600"
                  }`}
                >
                  {currentQr?.active !== false
                    ? "QR Đang hoạt động"
                    : "QR Đã khóa"}
                </span>
              </div>
              <h3
                id="qr-dialog-title"
                className="text-base font-semibold text-slate-900 mt-0.5"
              >
                Mã QR — {table.label}
              </h3>
            </div>
            <button
              type="button"
              onClick={handleAnimatedClose}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              aria-label="Đóng hộp thoại"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="p-4 md:p-5 space-y-3.5 overflow-y-auto overscroll-contain flex-1 min-h-0">
            {/* Thông báo vừa rotate */}
            {justRotated && (
              <div
                role="alert"
                className="p-3 bg-[#E8F4F0] border border-[#C6E7DC] rounded-2xl text-xs text-[#35977D] flex items-start gap-2 animate-in fade-in"
              >
                <RefreshCw
                  className="w-4 h-4 shrink-0 text-[#35977D] mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-bold">Đã đổi mã QR mới thành công!</p>
                  <p className="text-[11px] text-[#35977D]/80 mt-0.5">
                    Mã QR cũ đã mất hiệu lực. Vui lòng in và dán lại mã mới lên
                    bàn cho khách quét.
                  </p>
                </div>
              </div>
            )}

            {/* Thông báo lỗi nếu có */}
            {rotateError && (
              <div
                role="alert"
                className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-600 flex items-start gap-2"
              >
                <AlertTriangle
                  className="w-4 h-4 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{rotateError}</span>
              </div>
            )}

            {/* QR Code trung tâm */}
            {!isValidPublicUrl ? (
              <div className="flex flex-col items-center justify-center p-6 sm:p-8 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-center space-y-2">
                <QrCode
                  className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"
                  aria-hidden="true"
                />
                <p className="text-xs font-bold text-slate-900">
                  Bàn chưa có mã QR công khai
                </p>
                <p className="text-[11px] text-slate-500">
                  Mã QR có thể đã bị khóa hoặc thu hồi. Vui lòng kiểm tra lại
                  cấu hình bàn.
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center p-3 sm:p-4 bg-slate-50 rounded-xl sm:rounded-2xl border border-slate-200">
                <QrCodeView
                  value={fullPublicUrl}
                  size={150}
                  margin={4}
                  fgColor="#0F172A"
                  bgColor="#FFFFFF"
                  className="shadow-sm"
                />

                <div className="mt-2.5 w-full flex items-center justify-between gap-2 p-1.5 sm:p-2 bg-white rounded-xl border border-slate-200 text-xs min-w-0 overflow-hidden">
                  <span className="font-mono text-slate-500 truncate select-all flex-1 min-w-0 text-[11px] sm:text-xs">
                    {fullPublicUrl}
                  </span>
                  <a
                    href={fullPublicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 p-1.5 rounded-lg hover:bg-slate-50 text-[#35977D] font-semibold flex items-center gap-1 transition-colors text-[11px]"
                    title="Mở liên kết trong tab mới"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Mở tab mới</span>
                  </a>
                </div>
              </div>
            )}

            {/* Cảnh báo bảo mật phiên bàn */}
            <div className="p-2.5 sm:p-3 bg-slate-50 border border-slate-200 rounded-xl text-[11px] sm:text-xs text-slate-700 flex items-start gap-2 sm:gap-2.5 leading-normal">
              <ShieldAlert
                className="w-4 h-4 text-slate-500 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p>
                Mã QR dán tại bàn chỉ dẫn đến trang gọi món công khai. Để tránh
                gọi nhầm bàn, khách cần nhập <strong>mã phiên bàn</strong> do
                bạn cung cấp khi bắt đầu.
              </p>
            </div>

            {/* Bộ CTA chính: Tải SVG, Tải PNG, In */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={!isValidPublicUrl}
                onClick={handleDownloadSvg}
                className="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all shadow-none hover:border-[#35977D] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Download
                  className="w-3.5 h-3.5 text-[#35977D]"
                  aria-hidden="true"
                />
                <span>Tải SVG</span>
              </button>
              <button
                type="button"
                disabled={!isValidPublicUrl}
                onClick={handleDownloadPng}
                className="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all shadow-none hover:border-[#35977D] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Download
                  className="w-3.5 h-3.5 text-[#35977D]"
                  aria-hidden="true"
                />
                <span>Tải PNG</span>
              </button>
              <button
                type="button"
                disabled={!isValidPublicUrl}
                onClick={handlePrint}
                className="h-10 px-3 rounded-xl bg-[#35977D] hover:bg-[#2B836B] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all shadow-none active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                <span>{isPrinting ? "Đang mở in..." : "In phiếu QR"}</span>
              </button>
            </div>

            {/* Menu phụ: Đổi mã QR (Rotate) có xác nhận */}
            <div className="pt-1.5 sm:pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="w-full py-1.5 flex items-center justify-between text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors"
              >
                <span>Tùy chọn nâng cao (Đổi mã QR)</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-200 ${
                    showAdvanced ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {showAdvanced && (
                <div className="mt-2 p-3 bg-rose-50/50 border border-rose-200 rounded-2xl space-y-3">
                  <div className="flex items-start gap-2">
                    <div>
                      <h5 className="text-xs font-bold text-rose-700">
                        Đổi mã QR cho bàn
                      </h5>
                      <p className="text-[11px] text-rose-600 mt-0.5">
                        Khi đổi mã, mã QR cũ đã in sẽ lập tức vô hiệu hóa. Bạn
                        phải in và dán lại mã mới.
                      </p>
                    </div>
                  </div>

                  {hasActiveSession ? (
                    <div className="p-2 bg-white rounded-xl border border-rose-200 text-[11px] text-rose-600 font-medium">
                      Bàn đang có phiên hoạt động hoặc chờ thanh toán. Đổi mã bị
                      khóa để tránh gián đoạn khách đang dùng bữa.
                    </div>
                  ) : (
                    <>
                      {!showRotateConfirm ? (
                        <button
                          type="button"
                          onClick={() => setShowRotateConfirm(true)}
                          className="w-full h-9 px-3 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <RefreshCw
                            className="w-3.5 h-3.5"
                            aria-hidden="true"
                          />
                          <span>Yêu cầu đổi mã QR</span>
                        </button>
                      ) : (
                        <div className="p-3 bg-white rounded-xl border border-rose-300 space-y-2.5 animate-in fade-in">
                          <p className="text-xs font-bold text-rose-700">
                            Xác nhận: Mã QR cũ sẽ không còn hoạt động. Bạn chắc
                            chắn muốn đổi?
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setShowRotateConfirm(false)}
                              disabled={isRotating}
                              className="flex-1 h-8 px-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-white text-xs font-semibold text-slate-700"
                            >
                              Hủy
                            </button>
                            <button
                              type="button"
                              onClick={handleRotateQr}
                              disabled={isRotating}
                              className="flex-1 h-8 px-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-1"
                            >
                              {isRotating ? (
                                <>
                                  <Loader2
                                    className="w-3 h-3 animate-spin"
                                    aria-hidden="true"
                                  />
                                  <span>Đang đổi...</span>
                                </>
                              ) : (
                                <span>Xác nhận đổi</span>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
