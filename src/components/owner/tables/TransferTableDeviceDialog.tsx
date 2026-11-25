import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import type { OwnerTable } from "@/types/contracts/table-qr";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import { useAnimatedDialogClose } from "@/hooks/use-animated-dialog-close";
import { Input } from "@/components/ui";

interface TransferTableDeviceDialogProps {
  table: OwnerTable;
  isTransferringDevice: boolean;
  transferChallenge: string;
  setTransferChallenge: (challenge: string) => void;
  transferReason: string;
  setTransferReason: (reason: string) => void;
  transferConfirmed: boolean;
  setTransferConfirmed: (confirmed: boolean) => void;
  transferDeviceError: string | null;
  onClose: () => void;
  handleConfirmTransferDevice: () => void;
}

export function TransferTableDeviceDialog({
  table,
  isTransferringDevice,
  transferChallenge,
  setTransferChallenge,
  transferReason,
  setTransferReason,
  transferConfirmed,
  setTransferConfirmed,
  transferDeviceError,
  onClose,
  handleConfirmTransferDevice,
}: TransferTableDeviceDialogProps) {
  useScrollLock(true);
  const { isClosing, handleAnimatedClose } = useAnimatedDialogClose(onClose);

  return (
    <div
      className={`fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto ${
        isClosing ? "animate-dialog-backdrop-out" : "animate-dialog-backdrop-in"
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-device-title"
      aria-describedby="transfer-device-desc"
      onClick={() => !isTransferringDevice && handleAnimatedClose()}
    >
      <div
        className={`w-full max-w-md bg-white rounded-2xl sm:rounded-3xl p-5 sm:p-6 shadow-xl border border-slate-200 space-y-4 my-auto max-h-[calc(100dvh-1.5rem)] ${
          isClosing ? "animate-dialog-card-out" : "animate-dialog-card-in"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#E8F4F0] text-[#35977D] flex items-center justify-center shrink-0 shadow-xs">
            <RefreshCw className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3
              id="transfer-device-title"
              className="text-base font-bold text-slate-900"
            >
              Chuyển thiết bị cho {table.label}
            </h3>
            <p className="text-xs text-slate-500">
              Hỗ trợ khi khách bị mất kết nối, đổi điện thoại hoặc hết pin
            </p>
          </div>
        </div>

        <div
          id="transfer-device-desc"
          className="space-y-2 text-xs text-slate-700 bg-slate-50 p-3.5 rounded-2xl border border-slate-200"
        >
          <p className="font-semibold text-slate-900">
            Khi xác nhận chuyển thiết bị:
          </p>
          <ul className="space-y-1.5 list-disc list-inside text-slate-700">
            <li>
              Quyền gọi món của thiết bị cũ sẽ bị{" "}
              <strong>thu hồi ngay lập tức</strong>.
            </li>
            <li>
              Thiết bị mới sau khi quét QR / nhập mã PIN sẽ trở thành thiết
              bị đại diện mới của bàn.
            </li>
            <li>
              Toàn bộ các món ăn và lượt gọi trước đó vẫn được lưu giữ an
              toàn trong hóa đơn bàn.
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="transfer-challenge-input"
                className="block text-xs font-semibold text-slate-900"
              >
                Mã ghép đôi khách hàng (Bắt buộc, 43 ký tự)
              </label>
              <span
                className={`text-[11px] font-mono ${transferChallenge.trim().length === 43 ? "text-[#35977D] font-bold" : "text-slate-500"}`}
              >
                {transferChallenge.trim().length}/43
              </span>
            </div>
            <Input
              id="transfer-challenge-input"
              type="text"
              disabled={isTransferringDevice}
              value={transferChallenge}
              onChange={(e) => setTransferChallenge(e.target.value.trim())}
              placeholder="Dán hoặc nhập chính xác mã 43 ký tự do khách cung cấp..."
              className="font-mono tracking-wider"
            />
            <p className="text-[11px] text-slate-500">
              Mã hiển thị trên màn hình &quot;Nhờ quán hỗ trợ&quot; của
              thiết bị khách mới.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="transfer-reason-input"
              className="block text-xs font-semibold text-slate-900"
            >
              Lý do chuyển thiết bị (Bắt buộc, 5–500 ký tự)
            </label>
            <Input
              id="transfer-reason-input"
              type="text"
              disabled={isTransferringDevice}
              value={transferReason}
              onChange={(e) => setTransferReason(e.target.value)}
              placeholder="Ví dụ: Khách đổi điện thoại, máy cũ hết pin..."
              maxLength={500}
            />
          </div>

          <label
            className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all select-none ${
              transferConfirmed
                ? "bg-[#E8F4F0]/50 border-[#35977D]"
                : "bg-slate-50 border-slate-200/80 hover:bg-slate-100 hover:border-slate-300"
            }`}
          >
            <input
              type="checkbox"
              checked={transferConfirmed}
              onChange={(e) => setTransferConfirmed(e.target.checked)}
              className="qr-checkbox mt-0.5"
            />
            <span className="text-xs text-slate-700 leading-relaxed">
              Tôi xác nhận đã đối chiếu trực tiếp với khách tại bàn và đồng
              ý chuyển quyền đại diện cho thiết bị mới.
            </span>
          </label>
        </div>

        {transferDeviceError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-600">
            <AlertCircle
              className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{transferDeviceError}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={isTransferringDevice}
            onClick={handleAnimatedClose}
            className="h-9 px-3.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 transition-colors focus:outline-none focus:ring-2 focus:ring-[#35977D]"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={isTransferringDevice}
            onClick={handleConfirmTransferDevice}
            className="h-9 px-4 rounded-lg text-xs font-semibold bg-[#35977D] hover:bg-[#2B836B] text-white flex items-center gap-1.5 transition-colors shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#35977D] disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isTransferringDevice ? (
              <>
                <Loader2
                  className="w-3.5 h-3.5 animate-spin"
                  aria-hidden="true"
                />
                <span>Đang chuyển...</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Xác nhận chuyển thiết bị</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
