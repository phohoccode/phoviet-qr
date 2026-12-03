import { formatOrderLineVariantLabel } from "@/types/contracts/menu-variants";
import { Info } from "lucide-react";
import type { OrderDetail } from "@contracts";

interface Props {
  order: OrderDetail;
  ticketDisplay: string;
  formattedTotal: string;
  isHold: boolean;
}

export function OrderTrackingDetails({
  order,
  ticketDisplay,
  formattedTotal,
  isHold,
}: Props) {
  return (
    <div className="p-4 space-y-4 flex-1">
      <div className="bg-white rounded-2xl border border-[#E9ECEA] p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between border-b border-[#E9ECEA] pb-2.5">
          <span className="text-xs font-bold text-[#727B77] uppercase tracking-wider">
            Món đã gọi ({order.itemCount} phần)
          </span>
          <span className="text-xs font-semibold text-[#1D725E]">
            {ticketDisplay}
          </span>
        </div>

        <div className="divide-y divide-[#E9ECEA]/70">
          {order.lines.map((line) => (
            <div
              key={line.id}
              className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-md bg-[#F7F8F7] border border-[#E9ECEA] text-[11px] font-bold text-[#1D725E] flex items-center justify-center shrink-0">
                    {line.quantity}×
                  </span>
                  <p className="text-xs font-bold text-[#1D2522] truncate">
                    {formatOrderLineVariantLabel(
                      line.name,
                      line.variantName,
                    )}
                  </p>
                </div>

                {line.options.length > 0 && (
                  <p className="text-[11px] text-[#727B77] mt-0.5 pl-6">
                    {line.options.map((o) => o.name).join(", ")}
                  </p>
                )}

                {line.note && (
                  <p className="text-[11px] text-[#55605C] italic mt-0.5 pl-6">
                    Ghi chú: {line.note}
                  </p>
                )}
              </div>

              <span className="text-xs font-semibold text-[#1D2522] shrink-0 pt-0.5">
                {new Intl.NumberFormat("vi-VN").format(line.lineTotalVnd)} đ
              </span>
            </div>
          ))}
        </div>

        {/* Tổng tiền chốt */}
        <div className="pt-3 border-t border-[#E9ECEA] flex items-center justify-between">
          <span className="text-xs font-bold text-[#1D2522]">
            Tổng tiền:
          </span>
          <span className="text-base font-extrabold text-[#1D725E]">
            {formattedTotal}
          </span>
        </div>
      </div>

      {/* Lưu ý thanh toán */}
      {order.type === "takeaway" ? (
        <div className="p-3.5 rounded-2xl bg-[#FAFBFB] border border-[#E9ECEA] flex items-start gap-2.5 text-xs text-[#55605C]">
          <Info
            className="w-4 h-4 text-[#35977D] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold text-[#1D2522]">
              {isHold
                ? "Đang đối soát thanh toán VietQR"
                : order.paymentMethod === "cash"
                  ? "Đã thanh toán Tiền mặt"
                  : "Đã thanh toán VietQR"}
            </p>
            <p className="text-[11px] text-[#727B77] mt-0.5 leading-relaxed">
              {isHold
                ? "Giao dịch đang được đối soát với ngân hàng. Quý khách vui lòng liên hệ nhân viên nếu cần hỗ trợ."
                : `Đơn mang đi đã được thanh toán trước. Quý khách vui lòng đến quầy xuất trình số phiếu ${ticketDisplay} khi nhận món.`}
            </p>
          </div>
        </div>
      ) : (
        <div className="pt-3 border-t border-slate-200/70 flex items-start gap-2.5 text-xs text-[#55605C]">
          <Info
            className="w-4 h-4 text-[#35977D] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold text-[#1D2522]">
              Thanh toán tại bàn
            </p>
            <p className="text-[11px] text-[#727B77] mt-0.5 leading-relaxed">
              Khi dùng xong bữa, quý khách vui lòng báo nhân viên để thanh
              toán toàn bộ các đơn tại bàn.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
