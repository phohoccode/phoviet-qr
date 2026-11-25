"use client";

import React from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { TableBillOrder, TableBillView } from "../../customer/bill/types";
import { ORDER_STATUS_LABELS } from "../../../../docs/contracts/types";
import { formatOrderLineVariantLabel } from "@/types/contracts/menu-variants";

interface TableBillOrderBreakdownProps {
  bill: TableBillView | null;
  isOccupied: boolean;
  collapsedTickets: Record<string, boolean>;
  toggleTicketCollapse: (orderId: string) => void;
}

export const TableBillOrderBreakdown: React.FC<TableBillOrderBreakdownProps> = ({
  bill,
  isOccupied,
  collapsedTickets,
  toggleTicketCollapse,
}) => (
  bill && bill.orders.length > 0 ? (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
          Danh sách lần đặt ({bill.orders.length} lượt)
        </span>
        <span className="text-xs font-semibold text-slate-500">
          Mã phiên: {bill.session.id.slice(0, 8)}
        </span>
      </div>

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
              className={`bg-white rounded-xl border overflow-hidden shadow-none ${
                isCancelled
                  ? "border-rose-200 opacity-75"
                  : isReady
                    ? "border-emerald-200"
                    : "border-slate-200/75"
              }`}
            >
              <button
                type="button"
                onClick={() => toggleTicketCollapse(order.id)}
                className="w-full p-3.5 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
                aria-expanded={!isCollapsed}
              >
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-200 text-xs font-bold text-[#35977D] flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 tabular-nums">
                        Lượt gọi {ticketText}
                      </span>
                      <span
                        className={`text-[11px] font-medium leading-none px-2 py-0.5 rounded-full border ${
                          isCancelled
                            ? "bg-rose-50 text-rose-600 border-rose-200"
                            : isCompleted
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : isReady
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-sky-50 text-sky-700 border-sky-200"
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                    {formattedTime && (
                      <span className="text-xs font-normal text-slate-500 block mt-0.5">
                        <span className="tabular-nums">{formattedTime}</span> · <span className="tabular-nums">{order.itemCount}</span> phần
                        món
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 tabular-nums">
                    {new Intl.NumberFormat("vi-VN").format(
                      order.totalVnd,
                    )}{" "}
                    đ
                  </span>
                  {isCollapsed ? (
                    <ChevronDown className="w-4 h-4 text-slate-500" />
                  ) : (
                    <ChevronUp className="w-4 h-4 text-slate-500" />
                  )}
                </div>
              </button>

              {!isCollapsed && (
                <div className="px-3.5 pb-3.5 pt-1 border-t border-slate-200/60 divide-y divide-slate-200/60">
                  {order.lines.map((line) => (
                    <div
                      key={line.id}
                      className="py-2 first:pt-2 last:pb-0 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="w-4 h-4 rounded bg-slate-50 border border-slate-200 text-[11px] font-semibold text-[#35977D] flex items-center justify-center shrink-0 tabular-nums">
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
                            <p className="text-xs font-normal text-slate-500 mt-0.5 pl-5.5">
                              {line.options
                                .map((o) => o.name)
                                .join(", ")}
                            </p>
                          )}
                        {line.note && (
                          <p className="text-xs font-normal text-slate-700 italic mt-0.5 pl-5.5">
                            Ghi chú: {line.note}
                          </p>
                        )}
                      </div>
                      <span className="font-bold text-slate-900 shrink-0 tabular-nums text-xs sm:text-sm">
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
        },
      )}
    </div>
  ) : !isOccupied ? (
    <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center space-y-2">
      <p className="text-sm font-bold text-slate-900">
        Bàn hiện đang trống
      </p>
      <p className="text-xs text-slate-500">
        Mở phiên bàn để nhận khách và cấp mã PIN.
      </p>
    </div>
  ) : (
    <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center space-y-2">
      <p className="text-sm font-bold text-slate-900">
        Bàn chưa có đơn hàng
      </p>
      <p className="text-xs text-slate-500">
        Khách chưa gửi đơn nào trong phiên này.
      </p>
    </div>
  )
);
