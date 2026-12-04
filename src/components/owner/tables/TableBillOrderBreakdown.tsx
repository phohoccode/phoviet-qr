"use client";

import React from "react";
import { ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import type { TableBillOrder, TableBillView } from "../../customer/bill/types";
import { ORDER_STATUS_LABELS } from "@contracts";
import { formatOrderLineVariantLabel } from "@/types/contracts/menu-variants";
import { Badge } from "@/components/ui";
import { formatVndPrice } from "@/lib/format/currency";

interface TableBillOrderBreakdownProps {
  bill: TableBillView | null;
  isOccupied: boolean;
  isLoadingBill?: boolean;
  sessionId?: string | null;
  expectedOrderCount?: number;
  collapsedTickets: Record<string, boolean>;
  toggleTicketCollapse: (orderId: string) => void;
}

export const TableBillOrderBreakdown: React.FC<TableBillOrderBreakdownProps> = ({
  bill,
  isOccupied,
  isLoadingBill = false,
  sessionId = null,
  expectedOrderCount = 0,
  collapsedTickets,
  toggleTicketCollapse,
}) => (
  bill && bill.orders.length > 0 ? (
    <div className="bg-white">
      <div className="px-4 py-2.5 bg-[#FAFBFB] border-b border-slate-200/70 flex items-center justify-between">
        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
          Danh sách lần đặt ({bill.orders.length} lượt)
        </span>
        <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
          Mã phiên: {bill.session.id.slice(0, 8)}
        </span>
      </div>

      <div className="divide-y divide-slate-200/80">
        {bill.orders.map(
          (order: TableBillOrder, idx: number) => {
            const isCollapsed = Boolean(collapsedTickets[order.id]);
            const ticketText =
              order.ticketNo !== null &&
              order.ticketNo !== undefined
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
                className={`bg-white ${isCancelled ? "opacity-75" : ""}`}
              >
                <button
                  type="button"
                  onClick={() => toggleTicketCollapse(order.id)}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50/70 transition-colors"
                  aria-expanded={!isCollapsed}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-[#F7F8F7] text-xs font-bold text-[#35977D] flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-semibold text-slate-900 tabular-nums">
                          Lượt gọi {ticketText}
                        </span>
                        <Badge
                          variant={
                            isCancelled
                              ? "error"
                              : isCompleted || isReady
                                ? "success"
                                : "info"
                          }
                          size="xs"
                        >
                          {statusLabel}
                        </Badge>
                      </div>
                      {formattedTime && (
                        <span className="text-xs font-normal text-slate-500 block mt-0.5">
                          <span className="tabular-nums">{formattedTime}</span> ·{" "}
                          <span className="tabular-nums">{order.itemCount}</span>{" "}
                          phần món
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatVndPrice(order.totalVnd)}
                    </span>
                    {isCollapsed ? (
                      <ChevronDown className="w-4 h-4 text-slate-500" />
                    ) : (
                      <ChevronUp className="w-4 h-4 text-slate-500" />
                    )}
                  </div>
                </button>

                {!isCollapsed && (
                  <div className="px-4 pb-3.5 pt-1.5 border-t border-slate-100 divide-y divide-slate-100 bg-slate-50/35">
                    {order.lines.map((line) => (
                      <div
                        key={line.id}
                        className="py-2 first:pt-1.5 last:pb-0 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded-md bg-[#E8F4F0] text-[11px] font-semibold text-[#1D725E] flex items-center justify-center shrink-0 tabular-nums">
                              {line.quantity}×
                            </span>
                            <span className="font-semibold text-slate-900 truncate">
                              {formatOrderLineVariantLabel(
                                line.name,
                                line.variantName,
                              )}
                            </span>
                          </div>
                          {line.options &&
                            line.options.length > 0 && (
                              <p className="text-xs font-normal text-slate-500 mt-0.5 pl-6">
                                {line.options
                                  .map((o) => o.name)
                                  .join(", ")}
                              </p>
                            )}
                          {line.note && (
                            <p className="text-xs font-normal text-slate-700 italic mt-0.5 pl-6">
                              Ghi chú: {line.note}
                            </p>
                          )}
                        </div>
                        <span className="font-bold text-slate-900 shrink-0 tabular-nums text-xs sm:text-sm">
                          {formatVndPrice(line.lineTotalVnd)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          },
        )}
      </div>
    </div>
  ) : !isOccupied ? (
    <div className="px-4 py-10 bg-white text-center space-y-2">
      <p className="text-sm font-bold text-slate-900">
        Bàn hiện đang trống
      </p>
      <p className="text-xs text-slate-500">
        Mở phiên bàn để nhận khách và cấp mã PIN.
      </p>
    </div>
  ) : isLoadingBill && expectedOrderCount > 0 ? (
    <div className="px-4 py-8 bg-white text-center space-y-2">
      <div className="flex items-center justify-center gap-2 text-sm font-semibold text-slate-700">
        <Loader2 className="w-4 h-4 animate-spin text-[#35977D]" aria-hidden="true" />
        <span>Đang tải danh sách lượt gọi...</span>
      </div>
      {sessionId && (
        <p className="text-[11px] font-medium text-slate-400">
          Mã phiên: {sessionId.slice(0, 8)}
        </p>
      )}
    </div>
  ) : (
    <div className="px-4 py-10 bg-white text-center space-y-2">
      <p className="text-sm font-bold text-slate-900">
        Bàn chưa có đơn hàng
      </p>
      <p className="text-xs text-slate-500">
        Khách chưa gửi đơn nào trong phiên này.
      </p>
      {(bill?.session.id || sessionId) && (
        <p className="text-[11px] font-medium text-slate-400">
          Mã phiên: {(bill?.session.id || sessionId)!.slice(0, 8)}
        </p>
      )}
    </div>
  )
);
