import { formatOrderLineVariantLabel } from "@/types/contracts/menu-variants";
import type { TableBillOrder, TableBillView } from "./types";

function formatPaymentMethod(method?: string | null): string {
  if (method === "cash") return "Tiền mặt";
  if (method === "bank_transfer") return "Chuyển khoản";
  return "Thanh toán tại quầy";
}

interface TableBillPaidReceiptProps {
  bill: TableBillView;
  displayTable: string;
  formattedTotal: string;
  settledTime: string;
}

export function TableBillPaidReceipt({
  bill,
  displayTable,
  formattedTotal,
  settledTime,
}: TableBillPaidReceiptProps) {
  return (
    <div className="bg-white rounded-3xl border border-[#E9ECEA] p-4 sm:p-5 shadow-xs space-y-4">
      {/* Tiêu đề & Metadata hóa đơn */}
      <div className="border-b border-[#E9ECEA] pb-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#727B77] uppercase tracking-wider">
            HÓA ĐƠN {displayTable.toUpperCase()}
          </span>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#ECFDF3] text-[#027A48] border border-[#ABEFC6]">
            Đã thanh toán
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs pt-1 text-[#55605C]">
          <div>
            <span className="text-[11px] text-[#727B77] block">
              Thời gian:
            </span>
            <span className="font-semibold text-[#1D2522]">
              {settledTime}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-[#727B77] block">
              Phương thức:
            </span>
            <span className="font-semibold text-[#1D2522]">
              {formatPaymentMethod(bill.paymentMethod)}
            </span>
          </div>
          {(bill as { receiptId?: string }).receiptId && (
            <div className="col-span-2 pt-1 border-t border-[#E9ECEA]/60 flex items-center justify-between text-[11px] text-[#727B77]">
              <span>Mã biên nhận:</span>
              <span className="font-mono font-medium text-[#1D2522]">
                #
                {(bill as { receiptId: string }).receiptId
                  .slice(0, 8)
                  .toUpperCase()}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Danh sách các lượt gọi món & món đã dùng */}
      <div className="space-y-3">
        <span className="text-[11px] font-bold text-[#727B77] uppercase tracking-wider block">
          Chi tiết món đã phục vụ ({bill.orders.length} lượt gọi)
        </span>

        {bill.orders.map((order: TableBillOrder) => {
          const ticketText =
            order.ticketNo !== null && order.ticketNo !== undefined
              ? `#${String(order.ticketNo).padStart(3, "0")}`
              : `#${order.id.slice(0, 6).toUpperCase()}`;

          return (
            <div
              key={order.id}
              className="rounded-2xl border border-[#E9ECEA] bg-[#FAFBFB] overflow-hidden"
            >
              <div className="px-3.5 py-2.5 bg-[#F5F6F5] border-b border-[#E9ECEA] flex items-center justify-between text-xs">
                <span className="font-bold text-[#1D2522]">
                  Lượt gọi {ticketText}
                </span>
                <span className="font-semibold text-[#1D725E]">
                  {new Intl.NumberFormat("vi-VN").format(
                    order.totalVnd,
                  )}{" "}
                  đ
                </span>
              </div>

              <div className="p-3 divide-y divide-[#E9ECEA]/60">
                {order.lines.map((line) => (
                  <div
                    key={line.id}
                    className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded bg-[#E8F4F0] text-[10px] font-bold text-[#1D725E] flex items-center justify-center shrink-0">
                          {line.quantity}×
                        </span>
                        <span className="font-semibold text-[#1D2522] truncate">
                          {formatOrderLineVariantLabel(
                            line.name,
                            line.variantName,
                          )}
                        </span>
                      </div>
                      {line.options && line.options.length > 0 && (
                        <p className="text-[11px] text-[#727B77] mt-0.5 pl-5.5">
                          {line.options
                            .map((o) => o.name)
                            .join(", ")}
                        </p>
                      )}
                      {line.note && (
                        <p className="text-[11px] text-[#55605C] italic mt-0.5 pl-5.5">
                          Ghi chú: {line.note}
                        </p>
                      )}
                    </div>
                    <span className="font-semibold text-[#1D2522] shrink-0">
                      {new Intl.NumberFormat("vi-VN").format(
                        line.lineTotalVnd,
                      )}{" "}
                      đ
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Phân cách nét đứt & Tổng tiền đã thanh toán */}
      <div className="border-t border-dashed border-[#CBD5E1] pt-3.5 space-y-1">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-[#727B77] uppercase tracking-wider block">
              Tổng đã thanh toán
            </span>
            <span className="text-[11px] text-[#027A48] font-medium block">
              Giao dịch đã hoàn tất
            </span>
          </div>
          <div className="text-right">
            <span className="text-xl sm:text-2xl font-extrabold text-[#1D725E] block leading-tight">
              {formattedTotal}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
