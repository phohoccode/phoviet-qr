import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import type { OwnerTable } from "@/types/contracts/table-qr";
import { useScrollLock } from "@/hooks/use-scroll-lock";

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

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-dialog-backdrop-in overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-device-title"
      aria-describedby="transfer-device-desc"
      onClick={() => !isTransferringDevice && onClose()}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl sm:rounded-3xl p-5 sm:p-6 shadow-xl border border-[#E9ECEA] space-y-4 animate-dialog-card-in my-auto max-h-[calc(100dvh-1.5rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0 shadow-xs">
            <RefreshCw className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3
              id="transfer-device-title"
              className="text-base font-bold text-[#1D2522]"
            >
              Chuyển thiết bị cho {table.label}
            </h3>
            <p className="text-xs text-[#727B77]">
              Hỗ trợ khi khách bị mất kết nối, đổi điện thoại hoặc hết pin
            </p>
          </div>
        </div>

        <div
          id="transfer-device-desc"
          className="space-y-2 text-xs text-[#55605C] bg-[#F7F8F7] p-3.5 rounded-2xl border border-[#E9ECEA]"
        >
          <p className="font-semibold text-[#1D2522]">
            Khi xác nhận chuyển thiết bị:
          </p>
          <ul className="space-y-1.5 list-disc list-inside text-[#55605C]">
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
                className="block text-xs font-semibold text-[#1D2522]"
              >
                Mã ghép đôi khách hàng (Bắt buộc, 43 ký tự)
              </label>
              <span
                className={`text-[11px] font-mono ${transferChallenge.trim().length === 43 ? "text-[#1D725E] font-bold" : "text-[#727B77]"}`}
              >
                {transferChallenge.trim().length}/43
              </span>
            </div>
            <input
              id="transfer-challenge-input"
              type="text"
              value={transferChallenge}
              onChange={(e) => setTransferChallenge(e.target.value.trim())}
              placeholder="Dán hoặc nhập chính xác mã 43 ký tự do khách cung cấp..."
              className="w-full h-10 px-3.5 rounded-xl border border-[#E9ECEA] bg-[#F7F8F7] focus:bg-white text-xs font-mono tracking-wider text-[#1D2522] focus:outline-none focus:ring-2 focus:ring-[#35977D]/20 focus:border-[#35977D] transition-all"
            />
            <p className="text-[11px] text-[#727B77]">
              Mã hiển thị trên màn hình &quot;Nhờ quán hỗ trợ&quot; của
              thiết bị khách mới.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="transfer-reason-input"
              className="block text-xs font-semibold text-[#1D2522]"
            >
              Lý do chuyển thiết bị (Bắt buộc, 5–500 ký tự)
            </label>
            <input
              id="transfer-reason-input"
              type="text"
              value={transferReason}
              onChange={(e) => setTransferReason(e.target.value)}
              placeholder="Ví dụ: Khách đổi điện thoại, máy cũ hết pin..."
              maxLength={500}
              className="w-full h-9 px-3 rounded-lg border border-[#E9ECEA] bg-[#F7F8F7] focus:bg-white text-xs text-[#1D2522] focus:outline-none focus:ring-2 focus:ring-[#35977D]/20 focus:border-[#35977D] transition-all"
            />
          </div>

          <label
            className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all select-none ${
              transferConfirmed
                ? "bg-[#E8F4F0]/60 border-[#35977D]"
                : "bg-[#F7F8F7] border-[#E9ECEA] hover:bg-[#F2F4F3] hover:border-[#C6E7DC]"
            }`}
          >
            <input
              type="checkbox"
              checked={transferConfirmed}
              onChange={(e) => setTransferConfirmed(e.target.checked)}
              className="qr-checkbox mt-0.5"
            />
            <span className="text-xs text-[#55605C] leading-relaxed">
              Tôi xác nhận đã đối chiếu trực tiếp với khách tại bàn và đồng
              ý chuyển quyền đại diện cho thiết bị mới.
            </span>
          </label>
        </div>

        {transferDeviceError && (
          <div className="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] flex items-start gap-2 text-xs text-[#912018]">
            <AlertCircle
              className="w-4 h-4 text-[#B42318] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{transferDeviceError}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={isTransferringDevice}
            onClick={onClose}
            className="h-9 px-3.5 rounded-lg text-xs font-semibold bg-[#F1F3F2] hover:bg-[#E9ECEA] text-[#55605C] transition-colors focus:outline-none focus:ring-2 focus:ring-[#35977D]"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={isTransferringDevice}
            onClick={handleConfirmTransferDevice}
            className="h-9 px-4 rounded-lg text-xs font-semibold bg-[#1D725E] hover:bg-[#165B4B] text-white flex items-center gap-1.5 transition-colors shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#1D725E] disabled:opacity-60 disabled:cursor-not-allowed"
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
