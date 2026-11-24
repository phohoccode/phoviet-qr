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
  className?: string;
}

/**
 * OrderFilters — Bộ lọc danh sách đơn hàng cho Chủ quán (P3-G02 / P02).
 * - Desktop (>= md): Layout 2 hàng tiêu chuẩn (Hàng 1: View + Type, Hàng 2: Status chips).
 * - Mobile (< md): Layout 2 tầng tinh gọn theo chuẩn Mobile UX (Hình 4 & HTML reference):
 *   + Tầng 1: Segmented Control 3 tab (Hàng đợi, Lịch sử, Thanh toán)
 *   + Tầng 2: Status chips cuộn ngang tích hợp số lượng + Nút dropdown lọc kênh bán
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

  // Dữ liệu chip trạng thái trên mobile theo từng chế độ view
  const queueTotal = counts
    ? counts.accepted + counts.preparing + counts.ready
    : totalOrders ?? 0;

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

  return (
    <div className={`space-y-2.5 ${className}`}>
      {/* =================================================================
          1. GIAO DIỆN MOBILE TỐI ƯU (< md): 2 tầng tinh gọn (Hình 4 & HTML)
         ================================================================= */}
      <div className="md:hidden space-y-2.5">
        {/* Tầng 1: Segmented Control 3 tab (Hàng đợi / Lịch sử / Thanh toán) */}
        <div className="grid grid-cols-3 p-1 bg-slate-100 rounded-xl text-xs font-semibold">
          <button
            type="button"
            disabled={isLoading && view === "queue"}
            onClick={() => {
              if (view === "queue" && statusFilter === "all") return;
              onViewChange("queue");
              onStatusChange("all");
            }}
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition-all ${
              view === "queue"
                ? "bg-white text-emerald-800 shadow-sm font-bold"
                : "text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            {isLoading && view === "queue" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D725E]" />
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
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition-all ${
              view === "history"
                ? "bg-white text-emerald-800 shadow-sm font-bold"
                : "text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            {isLoading && view === "history" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D725E]" />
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
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition-all ${
              view === "exceptions"
                ? "bg-white text-rose-700 shadow-sm font-bold"
                : "text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            {isLoading && view === "exceptions" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D92D20]" />
            ) : (
              <Wallet className="w-3.5 h-3.5" />
            )}
            <span>Thanh toán</span>
            {exceptionCount > 0 && !(isLoading && view === "exceptions") && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-50 text-rose-600 text-[10px] font-extrabold border border-rose-200">
                {exceptionCount}
              </span>
            )}
          </button>
        </div>

        {/* Tầng 2: Status chips cuộn ngang + Nút dropdown lọc kênh bán */}
        <div className="flex items-center gap-2 relative">
          {/* Thanh cuộn ngang chứa status chips có padding phải */}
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
                  className={`shrink-0 px-3 py-1.5 rounded-full border text-xs font-semibold transition-all flex items-center gap-1.5 ${
                    isActive
                      ? "bg-[#1D725E] text-white border-[#1D725E] shadow-xs"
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

          {/* Gradient mờ nhẹ báo hiệu có thể cuộn ngang */}
          <div className="pointer-events-none absolute right-9 top-0 bottom-0 w-6 bg-gradient-to-l from-white to-transparent" />

          {/* Nút lọc kênh bán nhỏ gọn */}
          <div className="relative shrink-0" ref={channelDropdownRef}>
            <button
              type="button"
              onClick={() => setIsChannelDropdownOpen((prev) => !prev)}
              aria-label="Lọc hình thức phục vụ"
              aria-expanded={isChannelDropdownOpen}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-slate-200 bg-white text-slate-700 hover:border-[#1D725E] text-xs font-medium shadow-2xs transition-all"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#1D725E]" />
              {typeFilter !== "all" && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#1D725E]" />
              )}
            </button>

            {/* Dropdown Popover chọn Tất cả / Tại bàn / Mang đi */}
            {isChannelDropdownOpen && (
              <div className="absolute right-0 mt-2 w-44 bg-white rounded-2xl shadow-xl border border-slate-100 p-1.5 z-30 text-xs animate-in fade-in zoom-in-95 duration-100">
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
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
                      ? "bg-[#E8F4F0] text-[#1D725E] font-semibold"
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
                      ? "bg-[#E8F4F0] text-[#1D725E] font-semibold"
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
                      ? "bg-[#E8F4F0] text-[#1D725E] font-semibold"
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
          2. GIAO DIỆN DESKTOP NGUYÊN BẢN (>= md): Giữ nguyên 100% không đổi
         ================================================================= */}
      <div className="hidden md:block space-y-2.5">
        {/* Hàng 1: Chế độ xem & Loại đơn */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Nhóm Hàng đợi vs Lịch sử vs Ngoại lệ */}
          <div className="flex items-center p-1 bg-[#F1F3F2] rounded-xl border border-[#E9ECEA] text-xs font-semibold">
            <button
              type="button"
              disabled={isLoading && view === "queue"}
              onClick={() => {
                if (view === "queue" && statusFilter === "all") return;
                onViewChange("queue");
                onStatusChange("all");
              }}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors focus:outline-none ${
                view === "queue"
                  ? "bg-white text-[#1D725E] shadow-xs"
                  : "text-[#727B77] hover:text-[#1D2522]"
              } ${isLoading && view === "queue" ? "cursor-wait" : ""}`}
            >
              {isLoading && view === "queue" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D725E]" />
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
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors focus:outline-none ${
                view === "history"
                  ? "bg-white text-[#1D725E] shadow-xs"
                  : "text-[#727B77] hover:text-[#1D2522]"
              } ${isLoading && view === "history" ? "cursor-wait" : ""}`}
            >
              {isLoading && view === "history" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D725E]" />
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
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors focus:outline-none ${
                view === "exceptions"
                  ? "bg-white text-[#D92D20] shadow-xs"
                  : "text-[#727B77] hover:text-[#1D2522]"
              } ${isLoading && view === "exceptions" ? "cursor-wait" : ""}`}
            >
              {isLoading && view === "exceptions" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D92D20]" />
              ) : (
                <Wallet className="w-3.5 h-3.5" />
              )}
              <span>Thanh toán</span>
              {exceptionCount > 0 && !(isLoading && view === "exceptions") && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3F2] text-[#D92D20] text-[10px] font-extrabold border border-[#FECDCA]">
                  {exceptionCount}
                </span>
              )}
            </button>
          </div>

          {/* Nhóm Loại đơn: Tất cả / Tại bàn / Mang đi */}
          <div className="flex items-center p-1 bg-[#F7F8F7] rounded-xl border border-[#E9ECEA] text-xs font-semibold overflow-x-auto">
            <button
              type="button"
              disabled={isLoading && typeFilter === "all"}
              onClick={() => onTypeChange("all")}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap focus:outline-none ${
                typeFilter === "all"
                  ? "bg-white text-[#1D2522] shadow-xs"
                  : "text-[#727B77] hover:text-[#1D2522]"
              } ${isLoading && typeFilter === "all" ? "cursor-wait" : ""}`}
            >
              {isLoading && typeFilter === "all" ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin text-[#1D2522]" />
                  <span>Tất cả</span>
                </>
              ) : totalOrders !== null && totalOrders !== undefined ? (
                <span>Tất cả ({totalOrders})</span>
              ) : (
                <span>Tất cả</span>
              )}
            </button>

            <button
              type="button"
              disabled={isLoading && typeFilter === "dine_in"}
              onClick={() => onTypeChange("dine_in")}
              className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition-colors whitespace-nowrap focus:outline-none ${
                typeFilter === "dine_in"
                  ? "bg-white text-[#1D725E] shadow-xs"
                  : "text-[#727B77] hover:text-[#1D2522]"
              } ${isLoading && typeFilter === "dine_in" ? "cursor-wait" : ""}`}
            >
              {isLoading && typeFilter === "dine_in" ? (
                <Loader2 className="w-3 h-3 animate-spin text-[#1D725E]" />
              ) : (
                <MapPin className="w-3 h-3 text-[#1D725E]" />
              )}
              <span>
                Tại bàn
                {dineInCount !== null && dineInCount !== undefined
                  ? ` (${dineInCount})`
                  : ""}
              </span>
            </button>

            <button
              type="button"
              disabled={isLoading && typeFilter === "takeaway"}
              onClick={() => onTypeChange("takeaway")}
              className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition-colors whitespace-nowrap focus:outline-none ${
                typeFilter === "takeaway"
                  ? "bg-white text-[#55605C] shadow-xs"
                  : "text-[#727B77] hover:text-[#1D2522]"
              } ${isLoading && typeFilter === "takeaway" ? "cursor-wait" : ""}`}
            >
              {isLoading && typeFilter === "takeaway" ? (
                <Loader2 className="w-3 h-3 animate-spin text-[#55605C]" />
              ) : (
                <ShoppingBag className="w-3 h-3" />
              )}
              <span>
                Mang đi
                {takeawayCount !== null && takeawayCount !== undefined
                  ? ` (${takeawayCount})`
                  : ""}
              </span>
            </button>
          </div>
        </div>

        {/* Hàng 2: Trạng thái đơn (Pill tags) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-semibold text-[#727B77] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            disabled={isLoading && statusFilter === "all"}
            onClick={() => onStatusChange("all")}
            className={`px-3 py-1 rounded-full border transition-colors whitespace-nowrap flex items-center gap-1.5 focus:outline-none ${
              statusFilter === "all"
                ? "bg-[#1D725E] text-white border-[#1D725E]"
                : "bg-white text-[#727B77] border-[#E9ECEA] hover:border-[#C6E7DC]"
            } ${isLoading && statusFilter === "all" ? "cursor-wait" : ""}`}
          >
            {isLoading && statusFilter === "all" && (
              <Loader2 className="w-3 h-3 animate-spin text-white" />
            )}
            <span>Tất cả trạng thái</span>
          </button>

          {view === "queue" ? (
            <>
              <button
                type="button"
                disabled={isLoading && statusFilter === "accepted"}
                onClick={() => onStatusChange("accepted")}
                className={`px-3 py-1 rounded-full border transition-colors whitespace-nowrap flex items-center gap-1.5 focus:outline-none ${
                  statusFilter === "accepted"
                    ? "bg-[#1D725E] text-white border-[#1D725E]"
                    : "bg-white text-[#55605C] border-[#E9ECEA] hover:border-[#C6E7DC]"
                } ${isLoading && statusFilter === "accepted" ? "cursor-wait" : ""}`}
              >
                {isLoading && statusFilter === "accepted" && (
                  <Loader2 className="w-3 h-3 animate-spin text-white" />
                )}
                <span>Chờ làm</span>
              </button>
              <button
                type="button"
                disabled={isLoading && statusFilter === "preparing"}
                onClick={() => onStatusChange("preparing")}
                className={`px-3 py-1 rounded-full border transition-colors whitespace-nowrap flex items-center gap-1.5 focus:outline-none ${
                  statusFilter === "preparing"
                    ? "bg-[#1D528A] text-white border-[#1D528A]"
                    : "bg-white text-[#1D528A] border-[#D0E2F7] hover:bg-[#EBF3FB]"
                } ${isLoading && statusFilter === "preparing" ? "cursor-wait" : ""}`}
              >
                {isLoading && statusFilter === "preparing" && (
                  <Loader2 className="w-3 h-3 animate-spin text-white" />
                )}
                <span>Đang làm</span>
              </button>
              <button
                type="button"
                disabled={isLoading && statusFilter === "ready"}
                onClick={() => onStatusChange("ready")}
                className={`px-3 py-1 rounded-full border transition-colors whitespace-nowrap flex items-center gap-1.5 focus:outline-none ${
                  statusFilter === "ready"
                    ? "bg-[#165B4B] text-white border-[#165B4B]"
                    : "bg-white text-[#165B4B] border-[#C6E7DC] hover:bg-[#E8F4F0]"
                } ${isLoading && statusFilter === "ready" ? "cursor-wait" : ""}`}
              >
                {isLoading && statusFilter === "ready" && (
                  <Loader2 className="w-3 h-3 animate-spin text-white" />
                )}
                <span>Sẵn sàng</span>
              </button>
            </>
          ) : view === "history" ? (
            <>
              <button
                type="button"
                disabled={isLoading && statusFilter === "completed"}
                onClick={() => onStatusChange("completed")}
                className={`px-3 py-1 rounded-full border transition-colors whitespace-nowrap flex items-center gap-1.5 focus:outline-none ${
                  statusFilter === "completed"
                    ? "bg-[#1D725E] text-white border-[#1D725E]"
                    : "bg-white text-[#1D725E] border-[#C6E7DC] hover:bg-[#E8F4F0]"
                } ${isLoading && statusFilter === "completed" ? "cursor-wait" : ""}`}
              >
                {isLoading && statusFilter === "completed" && (
                  <Loader2 className="w-3 h-3 animate-spin text-white" />
                )}
                <span>Đã phục vụ</span>
              </button>
              <button
                type="button"
                disabled={isLoading && statusFilter === "cancelled"}
                onClick={() => onStatusChange("cancelled")}
                className={`px-3 py-1 rounded-full border transition-colors whitespace-nowrap flex items-center gap-1.5 focus:outline-none ${
                  statusFilter === "cancelled"
                    ? "bg-[#D92D20] text-white border-[#D92D20]"
                    : "bg-white text-[#D92D20] border-[#FECDCA] hover:bg-[#FEF3F2]"
                } ${isLoading && statusFilter === "cancelled" ? "cursor-wait" : ""}`}
              >
                {isLoading && statusFilter === "cancelled" && (
                  <Loader2 className="w-3 h-3 animate-spin text-white" />
                )}
                <span>Đã hủy</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={isLoading && statusFilter === "payment_exception"}
                onClick={() => onStatusChange("payment_exception")}
                className={`px-3 py-1 rounded-full border transition-colors whitespace-nowrap flex items-center gap-1.5 focus:outline-none ${
                  statusFilter === "payment_exception"
                    ? "bg-[#D92D20] text-white border-[#D92D20]"
                    : "bg-white text-[#D92D20] border-[#FECDCA] hover:bg-[#FEF3F2]"
                } ${isLoading && statusFilter === "payment_exception" ? "cursor-wait" : ""}`}
              >
                {isLoading && statusFilter === "payment_exception" && (
                  <Loader2 className="w-3 h-3 animate-spin text-white" />
                )}
                <span>Cần đối soát</span>
              </button>
              <button
                type="button"
                disabled={isLoading && statusFilter === "pending_payment"}
                onClick={() => onStatusChange("pending_payment")}
                className={`px-3 py-1 rounded-full border transition-colors whitespace-nowrap flex items-center gap-1.5 focus:outline-none ${
                  statusFilter === "pending_payment"
                    ? "bg-[#A76200] text-white border-[#A76200]"
                    : "bg-white text-[#A76200] border-[#FDE68A] hover:bg-[#FEF3C7]"
                } ${isLoading && statusFilter === "pending_payment" ? "cursor-wait" : ""}`}
              >
                {isLoading && statusFilter === "pending_payment" && (
                  <Loader2 className="w-3 h-3 animate-spin text-white" />
                )}
                <span>Chờ thanh toán</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Thanh tiến trình loading khi call API */}
      <div className="h-0.5 w-full bg-[#E9ECEA]/60 rounded-full overflow-hidden">
        {isLoading && (
          <div className="h-full w-2/5 bg-[#1D725E] rounded-full animate-indeterminate-bar" />
        )}
      </div>
    </div>
  );
};
