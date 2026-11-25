import { AlertTriangle, CheckCircle2, Loader2, RotateCcw } from "lucide-react";
import type { TablePaymentMethod } from "../../customer/bill/types";
import type {
  SettlementCautionReason,
  SettlementIntent,
} from "./table-settlement-caution";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import { useAnimatedDialogClose } from "@/hooks/use-animated-dialog-close";

interface TableSettlementDialogProps {
  tableLabel: string;
  isSubmittingSettle: boolean;
  formattedTotal: string;
  selectedMethod: TablePaymentMethod;
  isAcknowledged: boolean;
  setIsAcknowledged: (checked: boolean) => void;
  onClose: () => void;
  handleConfirmSettlement: () => void;
  cautionReasons?: SettlementCautionReason[];
  settlementIntent?: SettlementIntent;
}

export function TableSettlementDialog({
  tableLabel,
  isSubmittingSettle,
  formattedTotal,
  selectedMethod,
  isAcknowledged,
  setIsAcknowledged,
  onClose,
  handleConfirmSettlement,
  cautionReasons = [],
  settlementIntent = "confirm_and_release",
}: TableSettlementDialogProps) {
  useScrollLock(true);
  const { isClosing, handleAnimatedClose } = useAnimatedDialogClose(onClose);
  const hasCautions = cautionReasons.length > 0;
  const isHoldOnly = settlementIntent === "confirm_only";

  return (
    <div
      className={`fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto ${
        isClosing ? "animate-dialog-backdrop-out" : "animate-dialog-backdrop-in"
      }`}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="settle-dialog-title"
      aria-describedby="settle-dialog-desc"
      onClick={() => !isSubmittingSettle && handleAnimatedClose()}
    >
      <div
        className={`w-full max-w-sm bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-2xl p-5 sm:p-6 space-y-4 my-auto max-h-[calc(100dvh-1.5rem)] overflow-y-auto ${
          isClosing ? "animate-dialog-card-out" : "animate-dialog-card-in"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
            hasCautions
              ? "bg-amber-50 text-amber-600"
              : "bg-[#E8F4F0] text-[#35977D]"
          }`}
        >
          {hasCautions ? (
            <AlertTriangle className="w-6 h-6" />
          ) : (
            <CheckCircle2 className="w-6 h-6" />
          )}
        </div>

        <div>
          <h4
            id="settle-dialog-title"
            className="text-base font-bold text-slate-900"
          >
            {isHoldOnly
              ? `Xác nhận thu tiền & giữ ${tableLabel}?`
              : `Xác nhận thu tiền & giải phóng ${tableLabel}?`}
          </h4>
          <p
            id="settle-dialog-desc"
            className="text-xs text-slate-500 mt-1.5 leading-relaxed"
          >
            Số tiền phải thu:{" "}
            <span className="font-extrabold text-[#35977D] text-sm">
              {formattedTotal}
            </span>{" "}
            qua hình thức{" "}
            <span className="font-bold text-slate-900">
              {selectedMethod === "cash" ? "Tiền mặt" : "Chuyển khoản"}
            </span>
            .
          </p>
        </div>

        {hasCautions && (
          <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 space-y-1.5">
            <p className="text-xs font-bold text-amber-800">
              Lưu ý cần kiểm tra trước khi xác nhận:
            </p>
            <ul className="space-y-1.5">
              {cautionReasons.map((reason) => (
                <li key={reason.code} className="text-[11px] text-amber-800 leading-relaxed">
                  <span className="font-semibold">• {reason.title}:</span>{" "}
                  <span className="text-amber-700">{reason.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <label className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700 flex items-start gap-2.5 cursor-pointer select-none transition-all hover:bg-slate-100/70">
          <input
            type="checkbox"
            checked={isAcknowledged}
            onChange={(e) => setIsAcknowledged(e.target.checked)}
            className="qr-checkbox mt-0.5"
          />
          <span className="font-medium leading-relaxed">
            {hasCautions ? "Tôi đã kiểm tra các lưu ý trên và xác nhận đã nhận đủ " : "Tôi xác nhận đã nhận đủ "}
            <strong className="text-slate-900">{formattedTotal}</strong> qua{" "}
            <strong>
              {selectedMethod === "cash" ? "tiền mặt" : "chuyển khoản"}
            </strong>{" "}
            thực tế.
          </span>
        </label>

        <div className="pt-2 flex flex-col gap-2">
          <button
            type="button"
            disabled={isSubmittingSettle || !isAcknowledged}
            onClick={handleConfirmSettlement}
            className="w-full h-11 rounded-xl text-xs sm:text-sm font-bold bg-[#35977D] hover:bg-[#2B836B] active:scale-[0.99] text-white flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmittingSettle ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  {isHoldOnly
                    ? "Đang xác nhận thu tiền..."
                    : "Đang thu tiền & giải phóng bàn..."}
                </span>
              </>
            ) : (
              <span>
                {isHoldOnly
                  ? selectedMethod === "cash"
                    ? "Xác nhận thu tiền mặt & Giữ bàn"
                    : "Xác nhận đã nhận CK & Giữ bàn"
                  : selectedMethod === "cash"
                    ? "Xác nhận đã thu tiền mặt & Giải phóng bàn"
                    : "Xác nhận đã nhận CK & Giải phóng bàn"}
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={isSubmittingSettle}
            onClick={handleAnimatedClose}
            className="w-full h-11 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
          >
            Quay lại kiểm tra
          </button>
        </div>
      </div>
    </div>
  );
}

interface TablePinRotationDialogProps {
  tableLabel: string;
  isRotating: boolean;
  rotateError: string | null;
  onClose: () => void;
  handleRotatePin: () => void;
}

export function TablePinRotationDialog({
  tableLabel,
  isRotating,
  rotateError,
  onClose,
  handleRotatePin,
}: TablePinRotationDialogProps) {
  useScrollLock(true);
  const { isClosing, handleAnimatedClose } = useAnimatedDialogClose(onClose);

  return (
    <div
      className={`fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto ${
        isClosing ? "animate-dialog-backdrop-out" : "animate-dialog-backdrop-in"
      }`}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="rotate-dialog-title"
      aria-describedby="rotate-dialog-desc"
      onClick={() => !isRotating && handleAnimatedClose()}
    >
      <div
        className={`w-full max-w-sm bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-2xl p-5 sm:p-6 space-y-4 my-auto max-h-[calc(100dvh-1.5rem)] ${
          isClosing ? "animate-dialog-card-out" : "animate-dialog-card-in"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
          <RotateCcw className="w-5 h-5" />
        </div>

        <div>
          <h4
            id="rotate-dialog-title"
            className="text-base font-bold text-slate-900"
          >
            Tạo PIN mới cho {tableLabel}?
          </h4>
          <p
            id="rotate-dialog-desc"
            className="text-xs text-slate-500 mt-1.5 leading-relaxed"
          >
            PIN cũ sẽ ngừng hiệu lực ngay lập tức. Thiết bị của khách đã xác
            minh trước đó vẫn có thể tiếp tục gọi món. Lưu ý: Thao tác này
            không gia hạn thời gian của phiên bàn.
          </p>
        </div>

        {rotateError && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-600">
            {rotateError}
          </div>
        )}

        <div className="pt-2 flex flex-col gap-2">
          <button
            type="button"
            disabled={isRotating}
            onClick={handleRotatePin}
            className="w-full h-11 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            {isRotating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang tạo PIN...</span>
              </>
            ) : (
              <span>Xác nhận tạo PIN mới</span>
            )}
          </button>

          <button
            type="button"
            disabled={isRotating}
            onClick={handleAnimatedClose}
            className="w-full h-10 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
          >
            Hủy bỏ
          </button>
        </div>
      </div>
    </div>
  );
}

interface TableReleaseDialogProps {
  tableLabel: string;
  isSubmittingClose: boolean;
  actionError: string | null;
  onClose: () => void;
  handleCloseSession: () => void;
}

export function TableReleaseDialog({
  tableLabel,
  isSubmittingClose,
  actionError,
  onClose,
  handleCloseSession,
}: TableReleaseDialogProps) {
  useScrollLock(true);
  const { isClosing, handleAnimatedClose } = useAnimatedDialogClose(onClose);

  return (
    <div
      className={`fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto ${
        isClosing ? "animate-dialog-backdrop-out" : "animate-dialog-backdrop-in"
      }`}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="close-dialog-title"
      aria-describedby="close-dialog-desc"
      onClick={() => !isSubmittingClose && handleAnimatedClose()}
    >
      <div
        className={`w-full max-w-sm bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-2xl p-5 sm:p-6 space-y-4 my-auto max-h-[calc(100dvh-1.5rem)] ${
          isClosing ? "animate-dialog-card-out" : "animate-dialog-card-in"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-10 rounded-2xl bg-[#E8F4F0] text-[#35977D] flex items-center justify-center">
          <CheckCircle2 className="w-5 h-5" />
        </div>

        <div>
          <h4
            id="close-dialog-title"
            className="text-base font-bold text-slate-900"
          >
            Hoàn tất & Giải phóng {tableLabel || "bàn"}?
          </h4>
          <p
            id="close-dialog-desc"
            className="text-xs text-slate-500 mt-1.5 leading-relaxed"
          >
            Phiên bàn đã được thanh toán đầy đủ. Bấm xác nhận để đóng phiên
            hiện tại và giải phóng bàn cho lượt khách mới.
          </p>
        </div>

        {actionError && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-600">
            {actionError}
          </div>
        )}

        <div className="pt-2 flex flex-col gap-2">
          <button
            type="button"
            disabled={isSubmittingClose}
            onClick={handleCloseSession}
            className="w-full h-11 rounded-xl text-xs font-bold bg-[#35977D] hover:bg-[#2B836B] text-white flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            {isSubmittingClose ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang giải phóng bàn...</span>
              </>
            ) : (
              <span>Xác nhận giải phóng bàn</span>
            )}
          </button>

          <button
            type="button"
            disabled={isSubmittingClose}
            onClick={handleAnimatedClose}
            className="w-full h-10 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
          >
            Quay lại
          </button>
        </div>
      </div>
    </div>
  );
}
