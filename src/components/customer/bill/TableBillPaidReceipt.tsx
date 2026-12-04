import { formatOrderLineVariantLabel } from "@/types/contracts/menu-variants";
import { Badge } from "@/components/ui";
import { formatVndPrice } from "@/lib/format/currency";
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
    <div className="bg-white divide-y divide-[#E9ECEA]">
      {/* Tiêu đề & Metadata hóa đơn (Flat UI) */}
      <div className="px-4 py-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#55605C] uppercase tracking-wider">
            HÓA ĐƠN {displayTable.toUpperCase()}
          </span>
          <Badge variant="success" size="sm">
            Đã thanh toán
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs text-[#55605C]">
          <div className="p-2.5 rounded-xl bg-[#F7F8F7]">
            <span className="text-[11px] text-[#55605C] block">
              Thời gian:
            </span>
            <span className="font-semibold text-[#1D2522] mt-0.5 block">
              {settledTime}
            </span>
          </div>
          <div className="p-2.5 rounded-xl bg-[#F7F8F7]">
            <span className="text-[11px] text-[#55605C] block">
              Phương thức:
            </span>
            <span className="font-semibold text-[#1D2522] mt-0.5 block">
              {formatPaymentMethod(bill.paymentMethod)}
            </span>
          </div>
          {(bill as { receiptId?: string }).receiptId && (
            <div className="col-span-2 pt-1 flex items-center justify-between text-[11px] text-[#55605C]">
              <span>Mã hóa đơn:</span>
              <span className="font-mono font-semibold text-[#1D2522]">
                #
                {(bill as { receiptId: string }).receiptId
                  .slice(0, 8)
                  .toUpperCase()}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Danh sách các lượt gọi món & món đã dùng (Flat UI) */}
      <div className="px-4 py-3.5 space-y-3">
        <span className="text-[11px] font-bold text-[#55605C] uppercase tracking-wider block">
          Chi tiết món đã phục vụ ({bill.orders.length} lượt gọi)
        </span>

        <div className="space-y-3">
          {bill.orders.map((order: TableBillOrder) => {
            const ticketText =
              order.ticketNo !== null && order.ticketNo !== undefined
                ? `#${String(order.ticketNo).padStart(3, "0")}`
                : `#${order.id.slice(0, 6).toUpperCase()}`;

            return (
              <div key={order.id} className="space-y-2">
                <div className="px-3 py-2 rounded-xl bg-[#F7F8F7] flex items-center justify-between text-xs">
                  <span className="font-bold text-[#1D2522]">
                    Lượt gọi {ticketText}
                  </span>
                  <span className="font-semibold text-[#1D725E] tabular-nums">
                    {formatVndPrice(order.totalVnd)}
                  </span>
                </div>

                <div className="px-1 divide-y divide-[#E9ECEA]/70">
                  {order.lines.map((line) => (
                    <div
                      key={line.id}
                      className="py-2 first:pt-1 last:pb-0 flex items-start justify-between gap-3 text-xs"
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
                          <p className="text-[11px] text-[#55605C] mt-0.5 pl-5.5">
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
                      <span className="font-semibold text-[#1D2522] tabular-nums shrink-0">
                        {formatVndPrice(line.lineTotalVnd)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Phân cách nét đứt & Tổng tiền đã thanh toán */}
      <div className="px-4 py-4 border-t border-dashed border-[#CBD5E1]">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-[#55605C] uppercase tracking-wider block">
              Tổng đã thanh toán
            </span>
          </div>
          <div className="text-right">
            <span className="text-xl sm:text-2xl font-extrabold text-[#1D725E] tabular-nums block leading-tight">
              {formattedTotal}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
