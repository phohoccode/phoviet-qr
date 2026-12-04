import { ChevronDown, ChevronUp, UtensilsCrossed } from "lucide-react";
import { ORDER_STATUS_LABELS } from "@contracts";
import { formatOrderLineVariantLabel } from "@/types/contracts/menu-variants";
import { Badge } from "@/components/ui";
import { formatVndPrice } from "@/lib/format/currency";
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
      <div className="bg-white">
        <div className="px-4 py-2.5 border-b border-[#E9ECEA] bg-[#FAFBFB] flex items-center justify-between">
          <span className="text-xs font-bold text-[#55605C] uppercase tracking-wider">
            Các lượt gọi món ({bill.orders.length})
          </span>
          {bill.outstandingOrders > 0 && (
            <Badge variant="warning" size="sm">
              Còn {bill.outstandingOrders} đơn đang làm
            </Badge>
          )}
        </div>

        <div className="divide-y divide-[#E9ECEA]">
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
                className={`transition-colors ${
                  isCancelled
                    ? "bg-[#FEF3F2]/35 opacity-80"
                    : isReady
                      ? "bg-[#F0F9FF]/30"
                      : "bg-white"
                }`}
              >
                {/* Header lượt gọi */}
                <button
                  type="button"
                  onClick={() => toggleTicketCollapse(order.id)}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#FAFBFB] transition-colors"
                  aria-expanded={!isCollapsed}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-[#F7F8F7] text-xs font-bold text-[#1D725E] flex items-center justify-center shrink-0">
                      {sortedOrders.length - idx}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#1D2522]">
                          Lượt gọi {ticketText}
                        </span>
                        <Badge
                          variant={
                            isCancelled
                              ? "error"
                              : isCompleted
                                ? "success"
                                : isReady
                                  ? "info"
                                  : "brand"
                          }
                          size="xs"
                        >
                          {statusLabel}
                        </Badge>
                      </div>
                      {formattedTime && (
                        <span className="text-[11px] text-[#55605C] block mt-0.5">
                          {formattedTime} · {order.itemCount} món
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#1D2522] tabular-nums">
                      {formatVndPrice(order.totalVnd)}
                    </span>
                    {isCollapsed ? (
                      <ChevronDown className="w-4 h-4 text-[#55605C]" />
                    ) : (
                      <ChevronUp className="w-4 h-4 text-[#55605C]" />
                    )}
                  </div>
                </button>

                {/* Danh sách món trong lượt gọi */}
                {!isCollapsed && (
                  <div className="px-4 pb-3 pt-1 border-t border-[#E9ECEA]/60 divide-y divide-[#E9ECEA]/60">
                    {order.lines.map((line) => (
                      <div
                        key={line.id}
                        className="py-2 first:pt-2 last:pb-0 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="w-4 h-4 rounded bg-[#F7F8F7] text-[10px] font-bold text-[#1D725E] flex items-center justify-center shrink-0">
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
                )}
              </div>
            );
          })}
        </div>
      </div>
    ) : !isLoading && !errorMessage ? (
      /* Khi bàn chưa có đơn hàng nào */
      <div className="px-6 py-10 bg-white text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-[#F7F8F7] text-[#55605C] mx-auto flex items-center justify-center">
          <UtensilsCrossed className="w-6 h-6" />
        </div>
        <div>
          <h4 className="text-sm font-bold text-[#1D2522]">
            Chưa có món nào
          </h4>
          <p className="text-xs text-[#55605C] mt-1 max-w-xs mx-auto leading-relaxed">
            Bạn có thể xem thực đơn và gọi món bất cứ lúc nào trong bữa ăn.
          </p>
        </div>
      </div>
    ) : null
  );
}
