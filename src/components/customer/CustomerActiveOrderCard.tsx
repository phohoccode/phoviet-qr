import { Bell, CheckCircle2, ChefHat, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui";
import {
  getOrderStatusBadgeConfig,
  getOrderStatusSubtitle,
  type ActiveOrderSummary,
} from "./order/active-order-storage";

interface CustomerActiveOrderCardProps {
  activeOrder: ActiveOrderSummary;
  onTrack: () => void;
  ordersCount?: number;
  tableLabel?: string;
  onViewAllOrders?: () => void;
}

export function CustomerActiveOrderCard({
  activeOrder,
  onTrack,
  ordersCount = 1,
  tableLabel,
  onViewAllOrders,
}: CustomerActiveOrderCardProps) {
  const statusConfig = getOrderStatusBadgeConfig(activeOrder.status);
  const isDone = statusConfig.isCompleted;
  const isReady = activeOrder.status === "ready";
  const isMultiOrder = ordersCount > 1;

  const displayTable = tableLabel || activeOrder.tableLabel || "Bàn";

  return (
    <div className="px-4 pt-3 pb-1">
      <div
        className={`p-3.5 rounded-2xl border shadow-xs flex items-center justify-between gap-3 animate-dialog-card-in ${
          isDone
            ? "bg-gradient-to-r from-[#ECFDF3] via-white to-[#ECFDF3] border-[#ABEFC6]"
            : isReady
              ? "bg-gradient-to-r from-[#EFF8FF] via-white to-[#EFF8FF] border-[#B2DDFF]"
              : "bg-gradient-to-r from-[#E8F4F0] via-white to-[#E8F4F0] border-[#35977D]/40"
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs relative ${
              isDone
                ? "bg-[#027A48] text-white"
                : isReady
                  ? "bg-[#175CD3] text-white"
                  : "bg-[#1D725E] text-white"
            }`}
          >
            {isDone ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : isReady ? (
              <Bell className="w-5 h-5" />
            ) : (
              <ChefHat className="w-5 h-5" />
            )}
            {!isDone && (
              <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] ring-2 ring-white absolute -top-0.5 -right-0.5 animate-pulse" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex sm:items-center items-start sm:gap-2 gap-0.5 sm:flex-row flex-col">
              <span className="text-xs font-bold text-[#1D2522]">
                {isMultiOrder
                  ? `${ordersCount} lượt gọi món`
                  : activeOrder.ticketNo !== null &&
                      activeOrder.ticketNo !== undefined &&
                      activeOrder.ticketNo > 0
                    ? `Đơn #${String(activeOrder.ticketNo).padStart(3, "0")}`
                    : `Đơn #${activeOrder.id.slice(0, 6).toUpperCase()}`}
              </span>
              <Badge
                variant={statusConfig.variant}
                size="xs"
                className={statusConfig.badgeClass}
              >
                {statusConfig.label}
              </Badge>
            </div>
            <p className="text-[11px] text-[#55605C] truncate mt-0.5">
              {isMultiOrder
                ? `${displayTable} · ${ordersCount} lượt gọi món`
                : getOrderStatusSubtitle(activeOrder, true)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={isMultiOrder ? (onViewAllOrders ?? onTrack) : onTrack}
          className={`px-3 h-9 rounded-xl active:scale-95 text-white text-xs font-bold flex items-center gap-1 shadow-xs transition-all shrink-0 ${
            isDone
              ? "bg-[#027A48] hover:bg-[#05603A]"
              : isReady
                ? "bg-[#175CD3] hover:bg-[#124baf]"
                : "bg-[#1D725E] hover:bg-[#165B4B]"
          }`}
        >
          <span>{isMultiOrder ? "Xem chi tiết" : "Xem đơn"}</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
