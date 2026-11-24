"use client";

import React, { useState, useRef, useEffect } from "react";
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
  dineInCount,
  takeawayCount,
  counts,
  exceptionCount = 0,
  isLoading = false,
  viewMode = "grid",
  onViewModeChange,
  className = "",
}) => {
  // Trạng thái mở / đóng dropdown lọc kênh bán trên mobile
  const [isChannelDropdownOpen, setIsChannelDropdownOpen] = useState(false);
  const channelDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isChannelDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (
        channelDropdownRef.current &&
        !channelDropdownRef.current.contains(e.target as Node)
      ) {
        setIsChannelDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [isChannelDropdownOpen]);

  // Dữ liệu chip trạng thái theo từng chế độ view
  const queueTotal = counts
    ? counts.accepted + counts.preparing + counts.ready
    : totalOrders ?? 0;

  // Danh sách chip trên Mobile
  const mobileStatusChips =
    view === "queue"
      ? [
          { key: "all", label: `Tất cả (${queueTotal})` },
          { key: "accepted", label: `Chờ làm (${counts?.accepted ?? 0})` },
          { key: "preparing", label: `Đang làm (${counts?.preparing ?? 0})` },
          { key: "ready", label: `Sẵn sàng (${counts?.ready ?? 0})` },
        ]
      : view === "history"
        ? [
            { key: "all", label: "Tất cả" },
            { key: "completed", label: "Đã phục vụ" },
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
            key: "accepted",
            label: "Chờ làm",
            count: counts?.accepted ?? 0,
            dot: "bg-amber-500",
          },
          {
            key: "preparing",
            label: "Đang làm",
            count: counts?.preparing ?? 0,
            dot: "bg-blue-500",
          },
          {
            key: "ready",
            label: "Sẵn sàng",
            count: counts?.ready ?? 0,
            dot: "bg-emerald-500",
          },
        ]
      : view === "history"
        ? [
            { key: "all", label: "Tất cả", count: null, dot: null },
            {
              key: "completed",
              label: "Đã phục vụ",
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
        <div className="grid grid-cols-3 p-1 bg-slate-100 rounded-xl text-xs font-semibold h-9 items-center gap-1">
          <button
            type="button"
            disabled={isLoading && view === "queue"}
            onClick={() => {
              if (view === "queue" && statusFilter === "all") return;
              onViewChange("queue");
              onStatusChange("all");
            }}
            className={`flex items-center justify-center gap-1.5 h-7 rounded-lg transition-all ${
              view === "queue"
                ? "bg-white text-slate-900 shadow-none font-semibold"
                : "text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            {isLoading && view === "queue" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1B6B56]" />
            ) : (
              <Layers className="w-3.5 h-3.5" />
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
            className={`flex items-center justify-center gap-1.5 h-7 rounded-lg transition-all ${
              view === "history"
                ? "bg-white text-slate-900 shadow-none font-semibold"
                : "text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            {isLoading && view === "history" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1B6B56]" />
            ) : (
              <History className="w-3.5 h-3.5" />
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
            className={`flex items-center justify-center gap-1.5 h-7 rounded-lg transition-all ${
              view === "exceptions"
                ? "bg-white text-rose-700 shadow-none font-semibold"
                : "text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            {isLoading && view === "exceptions" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
            ) : (
              <Wallet className="w-3.5 h-3.5" />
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
        <div className="flex items-center gap-2 relative">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pr-6 flex-1 py-0.5">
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
                      ? "bg-[#1B6B56] text-white border-[#1B6B56] shadow-none"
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

          <div className="relative shrink-0" ref={channelDropdownRef}>
            <button
              type="button"
              onClick={() => setIsChannelDropdownOpen((prev) => !prev)}
              aria-label="Lọc hình thức phục vụ"
              aria-expanded={isChannelDropdownOpen}
              className="h-9 flex items-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-[#1B6B56] text-xs font-medium shadow-none transition-all"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#1B6B56]" />
              {typeFilter !== "all" && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#1B6B56]" />
              )}
            </button>

            {isChannelDropdownOpen && (
              <div className="absolute right-0 mt-2 w-44 bg-white rounded-2xl shadow-xl border border-slate-100 p-1.5 z-30 text-xs animate-in fade-in zoom-in-95 duration-100">
                <div className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Hình thức phục vụ
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onTypeChange("all");
                    setIsChannelDropdownOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl transition-colors ${
                    typeFilter === "all"
                      ? "bg-slate-100 text-slate-900 font-semibold"
                      : "text-slate-600 hover:bg-slate-50 font-medium"
                  }`}
                >
                  <span>Tất cả đơn</span>
                  {typeFilter === "all" && <Check className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onTypeChange("dine_in");
                    setIsChannelDropdownOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl transition-colors mt-0.5 ${
                    typeFilter === "dine_in"
                      ? "bg-slate-100 text-slate-900 font-semibold"
                      : "text-slate-600 hover:bg-slate-50 font-medium"
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>Tại bàn</span>
                  </span>
                  {typeFilter === "dine_in" && <Check className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onTypeChange("takeaway");
                    setIsChannelDropdownOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl transition-colors mt-0.5 ${
                    typeFilter === "takeaway"
                      ? "bg-slate-100 text-slate-900 font-semibold"
                      : "text-slate-600 hover:bg-slate-50 font-medium"
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5 text-slate-400" />
                    <span>Mang đi</span>
                  </span>
                  {typeFilter === "takeaway" && <Check className="w-3.5 h-3.5" />}
                </button>
              </div>
            )}
          </div>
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
                ? "bg-[#1B6B56] text-white border-[#1B6B56] shadow-none"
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
          <div className="flex items-center gap-2">
            <div className="h-9 flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/70 text-xs font-medium gap-1">
              <button
                type="button"
                onClick={() => onTypeChange("all")}
                className={`h-7 px-3 rounded-lg transition-all flex items-center justify-center ${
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
                className={`h-7 flex items-center gap-1.5 px-3 rounded-lg transition-all ${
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
                className={`h-7 flex items-center gap-1.5 px-3 rounded-lg transition-all ${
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
                className="h-9 flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/70 gap-1"
                title="Chuyển đổi bố cục hiển thị"
              >
                <button
                  type="button"
                  onClick={() => onViewModeChange("grid")}
                  className={`h-7 w-7 flex items-center justify-center rounded-lg transition-all ${
                    viewMode === "grid"
                      ? "bg-white text-[#1B6B56] shadow-none"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                  title="Lưới 2 cột (Giờ cao điểm)"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onViewModeChange("list")}
                  className={`h-7 w-7 flex items-center justify-center rounded-lg transition-all ${
                    viewMode === "list"
                      ? "bg-white text-[#1B6B56] shadow-none"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                  title="Danh sách 1 cột"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Thanh tiến trình loading khi call API */}
      <div className="h-0.5 w-full bg-slate-200/60 rounded-full overflow-hidden">
        {isLoading && (
          <div className="h-full w-2/5 bg-[#1B6B56] rounded-full animate-indeterminate-bar" />
        )}
      </div>
    </div>
  );
};
