"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  CheckCircle2,
  Copy,
  Check,
  QrCode,
  X,
  ExternalLink,
  Clock,
  ShieldCheck,
  Eye,
  EyeOff,
  RotateCcw,
  RefreshCw,
  Loader2,
  AlertCircle,
  KeyRound,
} from "lucide-react";
import type {
  OwnerSessionOpenedView,
  TableSummary,
  QRCodeView,
  OwnerTablePinView,
} from "../../../docs/contracts/types";
import { useOwnerSessionPin } from "./tables/use-owner-session-pin";
import { useAnimatedDialogClose } from "./use-animated-dialog-close";
import { useScrollLock } from "@/hooks/use-scroll-lock";

import {
  formatTablePin,
  extractContiguousPin,
} from "./tables/table-pin-format";
export {
  formatTablePin,
  extractContiguousPin,
} from "./tables/table-pin-format";

interface TableSessionOpenedDialogProps {
  openedView: OwnerSessionOpenedView;
  qrCode?: QRCodeView | null;
  onClose: () => void;
}

/**
 * TableSessionOpenedDialog — Hộp thoại thông báo kết quả mở phiên bàn (HOTFIX P2-HF01).
 * Thiết kế chuẩn Minimal Emerald POS:
 * - Thay mã dài bằng PIN 6 chữ số định dạng XXX XXX (e.g. 482 619).
 * - Sao chép 6 số liền nhau, bảo toàn số 0 đầu.
 * - Thay cảnh báo đỏ bằng ghi chú trung tính: "PIN chỉ dùng cho phiên bàn hiện tại. Không đăng công khai mã."
 * - QR link công khai /q/[code], không nhúng PIN.
 */
export const TableSessionOpenedDialog: React.FC<
  TableSessionOpenedDialogProps
> = ({ openedView, qrCode, onClose }) => {
  useScrollLock(true);

  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedQrLink, setCopiedQrLink] = useState(false);
  const { isClosing, handleAnimatedClose } = useAnimatedDialogClose(onClose);

  const rawSessionCode = openedView.sessionCredential.sessionCode;
  const displayPin = formatTablePin(rawSessionCode);
  const copyablePin = extractContiguousPin(rawSessionCode);

  const qrUrl = qrCode
    ? typeof window !== "undefined"
      ? `${window.location.origin}${qrCode.path}`
      : qrCode.path
    : null;

  const copyTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      copyTimers.current.forEach(clearTimeout);
    },
    [],
  );

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(copyablePin);
      setCopiedCode(true);
      copyTimers.current.push(setTimeout(() => setCopiedCode(false), 2000));
    } catch {
      // Fallback nếu clipboard API bị chặn
    }
  };

  const handleCopyQrLink = async () => {
    if (!qrUrl) return;
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopiedQrLink(true);
      copyTimers.current.push(setTimeout(() => setCopiedQrLink(false), 2000));
    } catch {
      // Fallback
    }
  };

  // Định dạng thời gian hết hạn
  const expiresAtDate = new Date(openedView.sessionCredential.expiresAt);
  const formattedExpiresAt = isNaN(expiresAtDate.getTime())
    ? openedView.sessionCredential.expiresAt
    : `${expiresAtDate.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} ngày ${expiresAtDate.toLocaleDateString("vi-VN")}`;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto ${
        isClosing ? "animate-dialog-backdrop-out" : "animate-dialog-backdrop-in"
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="opened-dialog-title"
      onClick={handleAnimatedClose}
    >
      <div
        className={`w-full max-w-md bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-1.5rem)] my-auto ${
          isClosing ? "animate-dialog-card-out" : "animate-dialog-card-in"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header thành công */}
        <div className="p-4 sm:p-5 bg-white border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#35977D]/10 text-[#35977D] flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3
                id="opened-dialog-title"
                className="text-base sm:text-lg font-bold text-slate-900"
              >
                Mở phiên {openedView.table.label}
              </h3>
              <p className="text-xs text-slate-500">
                Bàn đã sẵn sàng nhận đơn
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAnimatedClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Nội dung thông báo mã PIN 6 số */}
        <div className="p-4 sm:p-6 space-y-4 flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {/* Hộp PIN xác nhận bàn nổi bật chuẩn thiết kế P2-HF01 */}
          <div className="p-5 rounded-2xl bg-slate-50 border-2 border-dashed border-[#35977D] text-center">
            <span className="text-[11px] font-bold text-[#35977D] uppercase tracking-wider block mb-1">
              MÃ XÁC NHẬN BÀN
            </span>
            <div className="text-4xl sm:text-5xl font-mono font-bold text-slate-900 tracking-widest my-2 select-all tabular-nums">
              {displayPin}
            </div>
            <p className="text-xs text-slate-500 mb-3.5">
              Đọc mã này cho khách để gọi món
            </p>
            <button
              type="button"
              onClick={handleCopyCode}
              className={`h-10 px-5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all shadow-xs ${
                copiedCode
                  ? "bg-[#35977D] text-white"
                  : "bg-white border border-slate-200 hover:border-[#35977D] text-slate-900 hover:bg-slate-50"
              }`}
            >
              {copiedCode ? (
                <>
                  <Check className="w-4 h-4 text-white" aria-hidden="true" />
                  <span>Đã sao chép PIN!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-slate-500" aria-hidden="true" />
                  <span>Sao chép PIN</span>
                </>
              )}
            </button>
          </div>

          {/* Đường dẫn mã QR tương ứng */}
          {qrCode && (
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <QrCode
                  className="w-4 h-4 text-[#35977D] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-slate-500">QR bàn:</span>
                <span className="font-mono text-slate-900 truncate">
                  {qrCode.path}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyQrLink}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-900 flex items-center gap-1 transition-colors"
                >
                  {copiedQrLink ? (
                    <>
                      <Check className="w-3 h-3 text-[#35977D]" aria-hidden="true" />
                      <span>Đã chép link</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-slate-600" aria-hidden="true" />
                      <span>Chép link QR</span>
                    </>
                  )}
                </button>
                <a
                  href={qrCode.path}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-900 flex items-center gap-1 transition-colors"
                  aria-label="Mở trang đặt món của bàn"
                >
                  <span className="whitespace-nowrap">Xem QR</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>
            </div>
          )}

          {/* Thời gian hiệu lực */}
          <div className="flex items-center justify-between text-xs text-slate-500 px-1">
            <span className="flex items-center gap-1.5">
              <Clock
                className="w-3.5 h-3.5 text-[#35977D]"
                aria-hidden="true"
              />
              <span>Hiệu lực đến:</span>
            </span>
            <span className="font-medium text-slate-900">
              {formattedExpiresAt}
            </span>
          </div>

          {/* Ghi chú trung tính bảo mật theo P2-HF01 */}
          <div
            className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-500 flex items-center gap-2.5"
            role="note"
          >
            <ShieldCheck
              className="w-4 h-4 text-[#35977D] shrink-0"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              PIN chỉ dùng cho phiên bàn hiện tại. Không đăng công khai mã.
            </p>
          </div>
        </div>

        {/* Nút Đóng */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={handleAnimatedClose}
            className="w-full sm:w-auto h-11 px-6 rounded-xl bg-[#35977D] hover:bg-[#2B836B] text-white text-xs sm:text-sm font-bold shadow-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D]"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};

export interface TableDetailDialogProps {
  table: TableSummary;
  qrCode?: QRCodeView | null;
  onClose: () => void;
  onSessionUpdated?: (tableId: string, pinView: OwnerTablePinView) => void;
  onRefresh?: () => void;
  // Props-based handlers cho PIN lifecycle (HOTFIX P2-HF01)
  onRevealPin?: (
    tableId: string,
  ) => Promise<{ pin: string; isLegacy?: boolean }>;
  onRotatePin?: (tableId: string) => Promise<{ pin: string }>;
  onMigrateLegacyPin?: (tableId: string) => Promise<{ pin: string }>;
}

/**
 * TableDetailDialog — Xem chi tiết phiên bàn đang phục vụ & Quản lý PIN 6 số.
 * HOTFIX P2-HF01:
 * - Nút "Hiện PIN" gọi API owner reveal, hiển thị PIN 6 số an toàn.
 * - Nút "Ẩn PIN" và tự động dọn sạch PIN khỏi RAM/state khi đóng Dialog hoặc unmount.
 * - Nút "Tạo PIN mới" với AlertDialog xác nhận rõ: PIN cũ vô hiệu ngay, thiết bị cũ vẫn tiếp tục.
 * - CTA "Chuyển sang PIN 6 số" khi phiên là legacy.
 * - Chặn reveal khi bàn chưa có phiên hoặc checkout pending/closed.
 * - Không lưu PIN trong localStorage/sessionStorage.
 */
export const TableDetailDialog: React.FC<TableDetailDialogProps> = ({
  table,
  qrCode,
  onClose,
  onSessionUpdated,
  onRefresh,
  onRevealPin,
  onRotatePin,
  onMigrateLegacyPin,
}) => {
  useScrollLock(true);

  const session = table.session;
  const isOccupied = session !== null;
  const isCheckoutPending = session?.status === "checkout_pending";

  const {
    revealedPin,
    setRevealedPin,
    isRevealing,
    revealError,
    copiedPin,
    isLegacySession,
    isMigrating,
    migrateError,
    showRotateConfirm,
    setShowRotateConfirm,
    isRotating,
    rotateError,
    setRotateError,
    handleRevealPin,
    handleHidePin,
    handleCopyPin,
    handleConfirmRotatePin,
    handleMigrateLegacy,
  } = useOwnerSessionPin({
    table,
    onClose,
    onSessionUpdated,
    onRefresh,
    onRevealPin,
    onRotatePin,
    onMigrateLegacyPin,
  });
  const { isClosing, handleAnimatedClose } = useAnimatedDialogClose(
    onClose,
    () => setRevealedPin(null),
  );
  const {
    isClosing: isRotateClosing,
    handleAnimatedClose: handleCloseRotateConfirm,
  } = useAnimatedDialogClose(() => {
    setShowRotateConfirm(false);
    setRotateError(null);
  });

  const openedAtDate = session ? new Date(session.openedAt) : null;
  const formattedOpenedAt =
    openedAtDate && !isNaN(openedAtDate.getTime())
      ? `${openedAtDate.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} ngày ${openedAtDate.toLocaleDateString("vi-VN")}`
      : session?.openedAt || "—";

  return (
    <>
      <div
        className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto ${
          isClosing
            ? "animate-dialog-backdrop-out"
            : "animate-dialog-backdrop-in"
        }`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="table-detail-title"
        onClick={handleAnimatedClose}
      >
        <div
          className={`w-full max-w-md bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-1.5rem)] my-auto ${
            isClosing ? "animate-dialog-card-out" : "animate-dialog-card-in"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-4 py-3.5 sm:px-5 sm:py-4 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
            <div>
              <h3
                id="table-detail-title"
                className="text-base font-bold text-slate-900"
              >
                Chi tiết {table.label}
              </h3>
            </div>
            <button
              type="button"
              onClick={handleAnimatedClose}
              className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-50 transition-colors cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Nội dung chi tiết */}
          <div className="p-4 sm:p-5 space-y-3.5 sm:space-y-4 flex-1 min-h-0 overflow-y-auto overscroll-contain">
            {isOccupied ? (
              <>
                {/* Thẻ trạng thái phiên */}
                <div className="p-4 bg-white rounded-2xl border border-slate-200/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      Trạng thái phiên
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border-0 ${
                        isCheckoutPending
                          ? "bg-rose-500/10 text-rose-600"
                          : "bg-[#35977D]/10 text-[#35977D]"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isCheckoutPending ? "bg-rose-500" : "bg-[#35977D]"
                        }`}
                      />
                      {isCheckoutPending ? "Chờ thanh toán" : "Đang phục vụ"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-100">
                    <div>
                      <span className="text-[11px] text-slate-500 block">
                        Số đơn gọi
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        {session.orderCount} đơn
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">
                        Tổng tiền tạm tính
                      </span>
                      <span className="text-sm font-bold text-[#35977D]">
                        {new Intl.NumberFormat("vi-VN").format(
                          session.totalVnd,
                        )}{" "}
                        đ
                      </span>
                    </div>
                  </div>

                  <div className="text-xs text-slate-500 pt-1">
                    <span>Mở lúc: </span>
                    <span className="font-medium text-slate-900">
                      {formattedOpenedAt}
                    </span>
                  </div>
                </div>

                {/* Quản lý PIN Bàn (Chỉ cho phép khi phiên đang mở, chặn khi checkout_pending) */}
                {isCheckoutPending ? (
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-500 flex items-start gap-2.5">
                    <ShieldCheck
                      className="w-4 h-4 text-slate-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <p className="leading-relaxed">
                      Bàn đang ở trạng thái chờ thanh toán. Phiên gọi món đã
                      khóa và không yêu cầu cấp lại mã PIN.
                    </p>
                  </div>
                ) : isLegacySession ? (
                  /* CTA Chuyển sang PIN 6 số cho phiên legacy */
                  <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <KeyRound
                        className="w-4 h-4 text-amber-800 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div>
                        <h4 className="text-xs font-bold text-amber-800">
                          Phiên bàn đang dùng mã phiên cũ
                        </h4>
                        <p className="text-[11px] text-amber-800/90 mt-0.5 leading-relaxed">
                          Chuyển sang mã PIN 6 số để khách dễ dàng nhập khi quét
                          QR. Hệ thống không khôi phục mã cũ nhưng vẫn giữ
                          nguyên toàn bộ đơn gọi và phiên hiện tại.
                        </p>
                      </div>
                    </div>

                    {migrateError && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-700 flex items-center gap-1.5">
                        <AlertCircle
                          className="w-3.5 h-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{migrateError}</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleMigrateLegacy}
                      disabled={isMigrating}
                      className="w-full h-10 px-4 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer shadow-xs"
                    >
                      {isMigrating ? (
                        <>
                          <Loader2
                            className="w-3.5 h-3.5 animate-spin"
                            aria-hidden="true"
                          />
                          <span>Đang chuyển đổi...</span>
                        </>
                      ) : (
                        <>
                          <RefreshCw
                            className="w-3.5 h-3.5"
                            aria-hidden="true"
                          />
                          <span>Chuyển sang PIN 6 số</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  /* Vùng hiển thị & quản lý PIN 6 số */
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">
                        Mã xác nhận bàn (PIN)
                      </span>
                      {revealedPin && (
                        <span className="text-xs font-medium text-[#35977D] bg-[#35977D]/10 px-2.5 py-1 rounded-lg border-0">
                          Đang hiển thị
                        </span>
                      )}
                    </div>

                    {revealError && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                        <AlertCircle
                          className="w-4 h-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{revealError}</span>
                      </div>
                    )}

                    {revealedPin === null ? (
                      /* Khi chưa bấm Hiện PIN */
                      <div className="text-center py-2 space-y-2">
                        <p className="text-xs text-slate-500">
                          Chỉ hiển thị khi chủ quán chủ động bấm xem lại.
                        </p>
                        <button
                          type="button"
                          onClick={handleRevealPin}
                          disabled={isRevealing}
                          className="h-10 px-4 rounded-xl bg-white border border-slate-200 hover:border-[#35977D] text-xs font-bold text-[#35977D] inline-flex items-center gap-2 shadow-xs transition-all disabled:opacity-60 cursor-pointer"
                        >
                          {isRevealing ? (
                            <>
                              <Loader2
                                className="w-3.5 h-3.5 animate-spin"
                                aria-hidden="true"
                              />
                              <span>Đang tải PIN...</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Hiện PIN</span>
                            </>
                          )}
                        </button>
                      </div>
                    ) : (
                      /* Khi đã Hiện PIN thành công từ server */
                      <div className="space-y-3 text-center pt-1">
                        <div className="p-3 bg-white rounded-xl border-2 border-dashed border-[#35977D]">
                          <div className="text-3xl sm:text-4xl font-mono font-bold text-slate-900 tracking-widest tabular-nums select-all">
                            {formatTablePin(revealedPin)}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1">
                            PIN dùng cho phiên bàn hiện tại. Không đăng công
                            khai mã.
                          </p>
                        </div>

                        {/* Các hành động trên PIN: Sao chép / Ẩn / Tạo PIN mới */}
                        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={handleCopyPin}
                            className="h-9 px-3.5 rounded-xl bg-white border border-slate-200 hover:border-[#35977D] text-xs font-semibold text-slate-900 flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                          >
                            {copiedPin ? (
                              <>
                                <Check
                                  className="w-3.5 h-3.5 text-[#35977D]"
                                  aria-hidden="true"
                                />
                                <span className="text-[#35977D] font-bold">
                                  Đã chép!
                                </span>
                              </>
                            ) : (
                              <>
                                <Copy
                                  className="w-3.5 h-3.5 text-slate-500"
                                  aria-hidden="true"
                                />
                                <span>Sao chép PIN</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={handleHidePin}
                            className="h-9 px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <EyeOff
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>Ẩn PIN</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setShowRotateConfirm(true)}
                            className="h-9 px-3.5 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-xs font-semibold text-rose-600 flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                          >
                            <RotateCcw
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>Tạo PIN mới</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl">
                Bàn hiện đang trống và chưa có phiên phục vụ.
              </div>
            )}

            {/* Đường dẫn mã QR của bàn */}
            {qrCode && (
              <div className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <QrCode
                    className="w-4 h-4 text-[#35977D] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="font-mono text-slate-900 truncate">
                    {qrCode.path}
                  </span>
                </div>
                <a
                  href={qrCode.path}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-900 flex items-center gap-1 transition-colors border border-slate-200"
                >
                  <span className="whitespace-nowrap">Xem QR</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
            <button
              type="button"
              onClick={handleAnimatedClose}
              className="h-10 px-5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors shadow-xs cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>

      {/* AlertDialog xác nhận Tạo PIN mới */}
      {showRotateConfirm && (
        <div
          className={`fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs overflow-y-auto ${
            isRotateClosing
              ? "animate-dialog-backdrop-out"
              : "animate-dialog-backdrop-in"
          }`}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="rotate-dialog-title"
          aria-describedby="rotate-dialog-desc"
          onClick={() => {
            if (!isRotating) {
              handleCloseRotateConfirm();
            }
          }}
        >
          <div
            className={`w-full max-w-sm bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-2xl p-5 sm:p-6 space-y-4 my-auto max-h-[calc(100dvh-1.5rem)] ${
              isRotateClosing
                ? "animate-dialog-card-out"
                : "animate-dialog-card-in"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <RotateCcw className="w-5 h-5" aria-hidden="true" />
            </div>

            <div>
              <h4
                id="rotate-dialog-title"
                className="text-base font-bold text-slate-900"
              >
                Tạo PIN mới cho {table.label}?
              </h4>
              <p
                id="rotate-dialog-desc"
                className="text-xs text-slate-500 mt-1.5 leading-relaxed"
              >
                PIN cũ sẽ ngừng hiệu lực ngay lập tức. Những thiết bị của khách
                đã xác minh trước đó vẫn có thể tiếp tục gọi món. Thiết bị mới
                quét QR sẽ cần nhập PIN mới.
              </p>
            </div>

            {rotateError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{rotateError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleCloseRotateConfirm}
                disabled={isRotating}
                className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors disabled:opacity-60 cursor-pointer shadow-xs"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmRotatePin}
                disabled={isRotating}
                className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60 shadow-xs cursor-pointer"
              >
                {isRotating ? (
                  <>
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Đang tạo PIN...</span>
                  </>
                ) : (
                  <span>Xác nhận tạo PIN mới</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
