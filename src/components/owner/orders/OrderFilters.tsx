"use client";

import React from "react";
import {
  MapPin,
  ShoppingBag,
  Layers,
  History,
  Loader2,
  Wallet,
  SlidersHorizontal,
  Check,
  LayoutGrid,
  List,
} from "lucide-react";
import type { OrderStatus } from "../../../../docs/contracts/types";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/components/ui";

export type QueueViewType = "queue" | "history" | "exceptions";
export type OrderTypeFilter = "all" | "dine_in" | "takeaway";
export type OrderStatusFilter = "all" | OrderStatus;

export interface OrderFiltersProps {
  view: QueueViewType;
  onViewChange: (view: QueueViewType) => void;
  typeFilter: OrderTypeFilter;
  onTypeChange: (type: OrderTypeFilter) => void;
  statusFilter: OrderStatusFilter;
  onStatusChange: (status: OrderStatusFilter) => void;
  /** Tổng số đơn thực tế khớp bộ lọc (null nếu backend chưa xác nhận) */
  totalOrders?: number | null;
  /** Số lượng đơn tại bàn chính xác nếu backend hỗ trợ */
  dineInCount?: number | null;
  /** Số lượng đơn mang đi chính xác nếu backend hỗ trợ */
  takeawayCount?: number | null;
  counts?: {
    accepted: number;
    preparing: number;
    ready: number;
    paymentException: number;
  };
  exceptionCount?: number;
  isLoading?: boolean;
  viewMode?: "grid" | "list";
  onViewModeChange?: (mode: "grid" | "list") => void;
  className?: string;
}

/**
 * OrderFilters — Bộ lọc danh sách đơn hàng cho Chủ quán (P3-G02 / P02).
 * - Desktop (>= md): Hàng filter hợp nhất tinh gọn (Filter trạng thái kèm số đếm & chấm màu + Filter kênh + Switcher Grid/List).
 * - Mobile (< md): Layout 2 tầng tinh gọn theo chuẩn Mobile UX (Hình 4 & HTML reference) được giữ nguyên 100%.
 */
export const OrderFilters: React.FC<OrderFiltersProps> = ({
  view,
  onViewChange,
  typeFilter,
  onTypeChange,
  statusFilter,
  onStatusChange,
  totalOrders,
  counts,
  exceptionCount = 0,
  isLoading = false,
  viewMode = "grid",
  onViewModeChange,
  className = "",
}) => {
  // Dữ liệu chip trạng thái theo từng chế độ view
  const queueTotal = counts
    ? counts.accepted + counts.preparing + counts.ready
    : totalOrders ?? 0;

  // Danh sách chip trên Mobile
  const mobileStatusChips =
    view === "queue"
      ? [
          { key: "all", label: `Tất cả (${queueTotal})` },
          { key: "preparing", label: `Đang làm (${counts?.preparing ?? 0})` },
          ...((counts?.accepted ?? 0) > 0 || statusFilter === "accepted"
            ? [{ key: "accepted", label: `Chờ xác nhận (${counts?.accepted ?? 0})` }]
            : []),
          ...(typeFilter === "takeaway" || (counts?.ready ?? 0) > 0 || statusFilter === "ready"
            ? [{ key: "ready", label: `Sẵn sàng (${counts?.ready ?? 0})` }]
            : []),
        ]
      : view === "history"
        ? [
            { key: "all", label: "Tất cả" },
            { key: "completed", label: "Đã lên món" },
            { key: "cancelled", label: "Đã hủy" },
          ]
        : [
            {
              key: "payment_exception",
              label: `Cần đối soát (${counts?.paymentException ?? exceptionCount})`,
            },
            { key: "pending_payment", label: "Chờ thanh toán" },
          ];

  // Danh sách pills trạng thái trên Desktop kèm chấm màu chuẩn Design System
  const desktopStatusPills =
    view === "queue"
      ? [
          { key: "all", label: "Tất cả trạng thái", count: queueTotal, dot: null },
          {
            key: "preparing",
            label: "Đang làm",
            count: counts?.preparing ?? 0,
            dot: "bg-blue-500",
          },
          ...((counts?.accepted ?? 0) > 0 || statusFilter === "accepted"
            ? [
                {
                  key: "accepted",
                  label: "Chờ xác nhận",
                  count: counts?.accepted ?? 0,
                  dot: "bg-amber-500",
                },
              ]
            : []),
          ...(typeFilter === "takeaway" || (counts?.ready ?? 0) > 0 || statusFilter === "ready"
            ? [
                {
                  key: "ready",
                  label: "Sẵn sàng",
                  count: counts?.ready ?? 0,
                  dot: "bg-emerald-500",
                },
              ]
            : []),
        ]
      : view === "history"
        ? [
            { key: "all", label: "Tất cả", count: null, dot: null },
            {
              key: "completed",
              label: "Đã lên món",
              count: null,
              dot: "bg-emerald-500",
            },
            {
              key: "cancelled",
              label: "Đã hủy",
              count: null,
              dot: "bg-rose-500",
            },
          ]
        : [
            {
              key: "payment_exception",
              label: "Cần đối soát",
              count: counts?.paymentException ?? exceptionCount,
              dot: "bg-rose-500",
            },
            {
              key: "pending_payment",
              label: "Chờ thanh toán",
              count: null,
              dot: "bg-amber-500",
            },
          ];

  return (
    <div className={`space-y-2.5 ${className}`}>
      {/* =================================================================
          1. GIAO DIỆN MOBILE TỐI ƯU (< md): Giữ nguyên 100% không đổi
         ================================================================= */}
      <div className="md:hidden space-y-2.5">
        {/* Tầng 1: Segmented Control 3 tab (Hàng đợi / Lịch sử / Thanh toán) */}
        <div className="grid grid-cols-3 p-1 bg-slate-100 rounded-xl text-xs font-semibold min-h-11 items-center gap-1">
          <button
            type="button"
            disabled={isLoading && view === "queue"}
            onClick={() => {
              if (view === "queue" && statusFilter === "all") return;
              onViewChange("queue");
              onStatusChange("all");
            }}
            className={`flex items-center justify-center gap-1 sm:gap-1.5 h-9 px-1.5 rounded-lg whitespace-nowrap transition-all ${
              view === "queue"
                ? "bg-white text-slate-900 shadow-none font-semibold"
                : "text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            {isLoading && view === "queue" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#35977D] shrink-0" />
            ) : (
              <Layers className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>Hàng đợi</span>
          </button>

          <button
            type="button"
            disabled={isLoading && view === "history"}
            onClick={() => {
              if (view === "history" && statusFilter === "all") return;
              onViewChange("history");
              onStatusChange("all");
            }}
            className={`flex items-center justify-center gap-1 sm:gap-1.5 h-9 px-1.5 rounded-lg whitespace-nowrap transition-all ${
              view === "history"
                ? "bg-white text-slate-900 shadow-none font-semibold"
                : "text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            {isLoading && view === "history" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#35977D] shrink-0" />
            ) : (
              <History className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>Lịch sử</span>
          </button>

          <button
            type="button"
            disabled={isLoading && view === "exceptions"}
            onClick={() => {
              if (view === "exceptions" && statusFilter === "all") return;
              onViewChange("exceptions");
              onStatusChange("all");
            }}
            className={`flex items-center justify-center gap-1 sm:gap-1.5 h-9 px-1 rounded-lg whitespace-nowrap transition-all ${
              view === "exceptions"
                ? "bg-white text-rose-700 shadow-none font-semibold"
                : "text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            {isLoading && view === "exceptions" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600 shrink-0" />
            ) : (
              <Wallet className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>Thanh toán</span>
            {exceptionCount > 0 && !(isLoading && view === "exceptions") && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-50 text-rose-600 text-[11px] font-bold leading-none tabular-nums border border-rose-200">
                {exceptionCount}
              </span>
            )}
          </button>
        </div>

        {/* Tầng 2: Status chips cuộn ngang + Nút dropdown lọc kênh bán */}
        <div className="flex items-center gap-2 relative min-w-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pr-6 flex-1 min-w-0 py-0.5">
            {mobileStatusChips.map((chip) => {
              const isActive = statusFilter === chip.key;
              const isChipLoading = isLoading && statusFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  disabled={isChipLoading}
                  onClick={() => onStatusChange(chip.key as OrderStatusFilter)}
                  className={`shrink-0 h-9 px-3 rounded-xl border text-xs font-medium transition-all flex items-center gap-1.5 ${
                    isActive
                      ? "bg-[#35977D] text-white border-[#35977D] shadow-none"
                      : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                  }`}
                >
                  {isChipLoading && (
                    <Loader2 className="w-3 h-3 animate-spin text-current" />
                  )}
                  <span>{chip.label}</span>
                </button>
              );
            })}
          </div>

          <div className="pointer-events-none absolute right-9 top-0 bottom-0 w-6 bg-gradient-to-l from-white to-transparent" />

          <DropdownMenu
            aria-label="Lọc hình thức phục vụ"
            menuClassName="w-44"
            trigger={({ open, onClick, ...triggerAria }) => (
              <button
                type="button"
                onClick={onClick}
                {...triggerAria}
                aria-label="Lọc hình thức phục vụ"
                className={`h-9 flex items-center gap-1.5 px-3 rounded-xl border bg-white text-slate-700 text-xs font-medium shadow-none transition-all cursor-pointer ${
                  open
                    ? "border-[#35977D] ring-2 ring-[#35977D]/15"
                    : "border-slate-200 hover:border-[#35977D]"
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#35977D]" />
                {typeFilter !== "all" && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#35977D]" />
                )}
              </button>
            )}
          >
            <DropdownMenuLabel>Hình thức phục vụ</DropdownMenuLabel>
            <DropdownMenuItem
              tone={typeFilter === "all" ? "active" : "default"}
              onClick={() => onTypeChange("all")}
              trailing={
                typeFilter === "all" ? (
                  <Check className="w-3.5 h-3.5" />
                ) : undefined
              }
            >
              Tất cả đơn
            </DropdownMenuItem>
            <DropdownMenuItem
              tone={typeFilter === "dine_in" ? "active" : "default"}
              onClick={() => onTypeChange("dine_in")}
              className="mt-0.5"
              icon={<MapPin className="w-3.5 h-3.5 text-slate-400" />}
              trailing={
                typeFilter === "dine_in" ? (
                  <Check className="w-3.5 h-3.5" />
                ) : undefined
              }
            >
              Tại bàn
            </DropdownMenuItem>
            <DropdownMenuItem
              tone={typeFilter === "takeaway" ? "active" : "default"}
              onClick={() => onTypeChange("takeaway")}
              className="mt-0.5"
              icon={<ShoppingBag className="w-3.5 h-3.5 text-slate-400" />}
              trailing={
                typeFilter === "takeaway" ? (
                  <Check className="w-3.5 h-3.5" />
                ) : undefined
              }
            >
              Mang đi
            </DropdownMenuItem>
          </DropdownMenu>
        </div>
      </div>

      {/* =================================================================
          2. GIAO DIỆN DESKTOP THEO HTML MỚI (>= md)
         ================================================================= */}
      <div className="hidden md:block mb-3 shrink-0 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Filter trạng thái kèm số đếm trực tiếp & chấm màu */}
          <div className="flex flex-wrap items-center gap-1.5">
            {desktopStatusPills.map((p) => {
              const active = statusFilter === p.key;
              const isChipLoading = isLoading && statusFilter === p.key;
              const cls = active
                ? "bg-[#35977D] text-white border-[#35977D] shadow-none"
                : "bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50";

              return (
                <button
                  key={p.key}
                  type="button"
                  disabled={isChipLoading}
                  onClick={() => onStatusChange(p.key as OrderStatusFilter)}
                  className={`h-9 flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium transition-all ${cls}`}
                >
                  {isChipLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-current" />
                  ) : p.dot ? (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${active ? "bg-white" : p.dot}`}
                    />
                  ) : null}
                  <span>{p.label}</span>
                  {p.count !== null && p.count !== undefined && (
                    <span
                      className={`${active ? "text-emerald-100" : "text-slate-400"} font-bold tabular-nums`}
                    >
                      ({p.count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Filter kênh bán + Nút chuyển đổi Grid / List */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="h-11 flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/70 text-xs font-medium gap-1">
              <button
                type="button"
                onClick={() => onTypeChange("all")}
                className={`h-9 px-3 rounded-lg transition-all flex items-center justify-center whitespace-nowrap ${
                  typeFilter === "all"
                    ? "bg-white text-slate-900 shadow-none font-semibold"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => onTypeChange("dine_in")}
                className={`h-9 flex items-center gap-1.5 px-3 rounded-lg transition-all whitespace-nowrap ${
                  typeFilter === "dine_in"
                    ? "bg-white text-slate-900 shadow-none font-semibold"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Tại bàn</span>
              </button>
              <button
                type="button"
                onClick={() => onTypeChange("takeaway")}
                className={`h-9 flex items-center gap-1.5 px-3 rounded-lg transition-all whitespace-nowrap ${
                  typeFilter === "takeaway"
                    ? "bg-white text-slate-900 shadow-none font-semibold"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Mang đi</span>
              </button>
            </div>

            {/* Chuyển đổi chế độ xem 2 cột / 1 cột */}
            {onViewModeChange && (
              <div
                className="h-11 flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/70 gap-1"
                title="Chuyển đổi bố cục hiển thị"
              >
                <button
                  type="button"
                  onClick={() => onViewModeChange("grid")}
                  className={`h-9 w-9 flex items-center justify-center rounded-lg transition-all ${
                    viewMode === "grid"
                      ? "bg-white text-[#35977D] shadow-none"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                  title="Lưới 2 cột (Giờ cao điểm)"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onViewModeChange("list")}
                  className={`h-9 w-9 flex items-center justify-center rounded-lg transition-all ${
                    viewMode === "list"
                      ? "bg-white text-[#35977D] shadow-none"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                  title="Danh sách 1 cột"
                >
                  <List className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Thanh tiến trình loading khi call API */}
      <div className="h-0.5 w-full bg-slate-200/60 rounded-full overflow-hidden">
        {isLoading && (
          <div className="h-full w-2/5 bg-[#35977D] rounded-full animate-indeterminate-bar" />
        )}
      </div>
    </div>
  );
};
