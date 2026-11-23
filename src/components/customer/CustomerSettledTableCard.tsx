import { CheckCircle2, PlusCircle, Receipt, RefreshCw } from "lucide-react";
import { formatSettledTime } from "./bill";

interface CustomerSettledTableCardProps {
  settledAt?: string | null;
  isReloading: boolean;
  onStartNewOrder: () => void;
  onOpenBill: () => void;
  onReload: () => void;
}

export function CustomerSettledTableCard({
  settledAt,
  isReloading,
  onStartNewOrder,
  onOpenBill,
  onReload,
}: CustomerSettledTableCardProps) {
  return (
    <div className="px-4 py-8 text-center space-y-4 max-w-sm mx-auto animate-dialog-card-in">
      <div className="w-16 h-16 rounded-3xl bg-[#ECFDF3] border border-[#ABEFC6] text-[#027A48] mx-auto flex items-center justify-center shadow-xs">
        <CheckCircle2 className="w-8 h-8 text-[#027A48]" />
      </div>

      <div className="space-y-1">
        <span className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#ECFDF3] text-[#027A48] border border-[#ABEFC6]">
          Đã hoàn tất thanh toán
        </span>
        <h3 className="text-lg font-bold text-[#1D2522]">
          Thanh toán thành công
        </h3>
        <p className="text-xs text-[#55605C] leading-relaxed">
          Hóa đơn đã được thanh toán và phiên bàn đã đóng. Cảm ơn quý
          khách và hẹn gặp lại!
        </p>
      </div>

      {/* Thông tin thời gian thanh toán & thời hạn lưu trữ hóa đơn */}
      <div className="p-3.5 bg-[#FAFBFB] border border-[#E9ECEA] rounded-2xl text-left space-y-2 text-xs">
        {settledAt && (
          <div className="flex items-center justify-between text-[#55605C]">
            <span className="text-[#727B77]">Thời gian hoàn tất:</span>
            <span className="font-semibold text-[#1D2522]">
              {formatSettledTime(settledAt) ||
                "Vừa xong"}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between text-[#55605C]">
          <span className="text-[#727B77]">Thời gian lưu hóa đơn:</span>
          <span className="font-semibold text-[#1D725E]">
            48 giờ sau khi thanh toán
          </span>
        </div>
        <p className="text-[11px] text-[#727B77] border-t border-[#E9ECEA] pt-2">
          Quý khách có thể xem lại chi tiết hóa đơn hoặc quét lại mã QR
          bất cứ lúc nào trong 48 giờ.
        </p>
      </div>

      <div className="space-y-2 pt-1">
        {/* NÚT BẮT ĐẦU ĐẶT MÓN MỚI (PRIMARY CTA) */}
        <button
          type="button"
          onClick={onStartNewOrder}
          className="w-full h-11 px-4 rounded-xl bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-xs"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Bắt đầu đặt món mới</span>
        </button>

        <button
          type="button"
          onClick={onOpenBill}
          className="w-full h-10 px-4 rounded-xl bg-[#FAFBFB] hover:bg-[#E8F4F0] border border-[#35977D]/40 text-[#1D725E] text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-2xs"
        >
          <Receipt className="w-4 h-4" />
          <span>Xem lại hóa đơn bàn</span>
        </button>

        <button
          type="button"
          onClick={onReload}
          disabled={isReloading}
          className="w-full h-10 px-4 rounded-xl bg-white hover:bg-[#F7F8F7] active:scale-98 border border-[#E9ECEA] text-[#55605C] hover:text-[#1D2522] text-xs font-medium flex items-center justify-center gap-1.5 transition-all disabled:opacity-60"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isReloading ? "animate-spin text-[#1D725E]" : ""}`}
          />
          <span>
            {isReloading ? "Đang làm mới..." : "Làm mới trang"}
          </span>
        </button>
      </div>
    </div>
  );
}
