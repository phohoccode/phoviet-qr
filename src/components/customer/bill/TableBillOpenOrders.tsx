import { ChevronDown, ChevronUp, UtensilsCrossed } from "lucide-react";
import { ORDER_STATUS_LABELS } from "../../../../docs/contracts/types";
import { formatOrderLineVariantLabel } from "@/types/contracts/menu-variants";
import type { TableBillOrder, TableBillView } from "./types";

interface TableBillOpenOrdersProps {
  bill: TableBillView | null;
  isLoading: boolean;
  errorMessage: string | null;
  collapsedTickets: Record<string, boolean>;
  toggleTicketCollapse: (orderId: string) => void;
}

export function TableBillOpenOrders({
  bill,
  isLoading,
  errorMessage,
  collapsedTickets,
  toggleTicketCollapse,
}: TableBillOpenOrdersProps) {
  const sortedOrders = bill
    ? [...bill.orders].sort((a, b) => {
        const aTime = Date.parse(a.acceptedAt || a.createdAt);
        const bTime = Date.parse(b.acceptedAt || b.createdAt);
        return (
          bTime - aTime ||
          (b.ticketNo ?? 0) - (a.ticketNo ?? 0) ||
          b.id.localeCompare(a.id)
        );
      })
    : [];

  return (
    bill && bill.orders.length > 0 ? (
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-bold text-[#727B77] uppercase tracking-wider">
            Các lượt gọi món ({bill.orders.length})
          </span>
          {bill.outstandingOrders > 0 && (
            <span className="text-[11px] font-semibold text-[#B54708] bg-[#FEF6EE] px-2 py-0.5 rounded-full border border-[#F9DBAF]">
              Còn {bill.outstandingOrders} đơn đang làm
            </span>
          )}
        </div>

        {sortedOrders.map((order: TableBillOrder, idx: number) => {
          const isCollapsed = Boolean(collapsedTickets[order.id]);
          const ticketText =
            order.ticketNo !== null && order.ticketNo !== undefined
              ? `#${String(order.ticketNo).padStart(3, "0")}`
              : `#${order.id.slice(0, 6).toUpperCase()}`;

          const orderTime = order.acceptedAt || order.createdAt;
          const formattedTime = orderTime
            ? new Date(orderTime).toLocaleTimeString("vi-VN", {
                hour: "2-digit",
                minute: "2-digit",
              })
            : "";

          const statusLabel =
            ORDER_STATUS_LABELS[order.status] || order.status;
          const isCancelled = order.status === "cancelled";
          const isReady = order.status === "ready";
          const isCompleted = order.status === "completed";

          return (
            <div
              key={order.id}
              className={`bg-white rounded-2xl border overflow-hidden shadow-2xs transition-colors ${
                isCancelled
                  ? "border-[#FECDCA] opacity-75"
                  : isReady
                    ? "border-[#B2DDFF]"
                    : "border-[#E9ECEA]"
              }`}
            >
              {/* Header lượt gọi */}
              <button
                type="button"
                onClick={() => toggleTicketCollapse(order.id)}
                className="w-full p-3.5 flex items-center justify-between text-left hover:bg-[#FAFBFB] transition-colors"
                aria-expanded={!isCollapsed}
              >
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-[#F7F8F7] border border-[#E9ECEA] text-xs font-bold text-[#1D725E] flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#1D2522]">
                        Lượt gọi {ticketText}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          isCancelled
                            ? "bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]"
                            : isCompleted
                              ? "bg-[#ECFDF3] text-[#027A48] border-[#ABEFC6]"
                              : isReady
                                ? "bg-[#EFF8FF] text-[#175CD3] border-[#B2DDFF]"
                                : "bg-[#E8F4F0] text-[#1D725E] border-[#C6E7DC]"
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                    {formattedTime && (
                      <span className="text-[11px] text-[#727B77] block mt-0.5">
                        {formattedTime} · {order.itemCount} món
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#1D2522]">
                    {new Intl.NumberFormat("vi-VN").format(
                      order.totalVnd,
                    )}{" "}
                    đ
                  </span>
                  {isCollapsed ? (
                    <ChevronDown className="w-4 h-4 text-[#727B77]" />
                  ) : (
                    <ChevronUp className="w-4 h-4 text-[#727B77]" />
                  )}
                </div>
              </button>

              {/* Danh sách món trong lượt gọi */}
              {!isCollapsed && (
                <div className="px-3.5 pb-3.5 pt-1 border-t border-[#E9ECEA]/60 divide-y divide-[#E9ECEA]/60">
                  {order.lines.map((line) => (
                    <div
                      key={line.id}
                      className="py-2 first:pt-2 last:pb-0 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="w-4 h-4 rounded bg-[#F7F8F7] border border-[#E9ECEA] text-[10px] font-bold text-[#1D725E] flex items-center justify-center shrink-0">
                            {line.quantity}×
                          </span>
                          <span className="font-semibold text-[#1D2522] truncate">
                            {formatOrderLineVariantLabel(
                              line.name,
                              line.variantName,
                            )}
                          </span>
                        </div>

                        {line.options &&
                          line.options.length > 0 && (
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
              )}
            </div>
          );
        })}
      </div>
    ) : !isLoading && !errorMessage ? (
      /* Khi bàn chưa có đơn hàng nào */
      <div className="p-8 bg-white rounded-2xl border border-[#E9ECEA] text-center space-y-3 shadow-2xs">
        <div className="w-12 h-12 rounded-2xl bg-[#F7F8F7] text-[#727B77] mx-auto flex items-center justify-center">
          <UtensilsCrossed className="w-6 h-6" />
        </div>
        <div>
          <h4 className="text-sm font-bold text-[#1D2522]">
            Bàn chưa có đơn hàng
          </h4>
          <p className="text-xs text-[#727B77] mt-1 max-w-xs mx-auto leading-relaxed">
            Quý khách có thể xem thực đơn và chọn món bất cứ lúc nào
            trong bữa ăn.
          </p>
        </div>
      </div>
    ) : null
  );
}
