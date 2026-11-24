"use client";

import React from "react";
import {
  RefreshCw,
  Tv,
  Layers,
  History,
  Wallet,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { ConnectionViewState } from "@/components/realtime";
import type { QueueViewType } from "./OrderFilters";

export interface QueueHeaderProps {
  view?: QueueViewType;
  onViewChange?: (view: QueueViewType) => void;
  counts: {
    accepted: number;
    preparing: number;
    ready: number;
    paymentException: number;
  };
  lastUpdated?: Date | null;
  historyCount?: number;
  isLoading: boolean;
  onRefresh: () => void;
  connectionState?: ConnectionViewState;
  onRetryConnection?: () => void;
  isSoundEnabled?: boolean;
  onToggleSound?: () => void;
  className?: string;
}

/**
 * QueueHeader — Streamlined Toolbar cho Tab Đơn hàng trên Desktop (>= md) theo chuẩn HTML mới:
 * - Trái: Tiêu đề "Đơn hàng" + Sub-tabs (Hàng đợi, Lịch sử, Thanh toán)
 * - Phải: Nút mở Màn hình bếp, Âm thanh và Làm mới
 */
export const QueueHeader: React.FC<QueueHeaderProps> = ({
  view = "queue",
  onViewChange,
  counts,
  historyCount = 0,
  isLoading,
  onRefresh,
  isSoundEnabled = true,
  onToggleSound,
  className = "",
}) => {
  return (
    <div
      className={`hidden md:flex bg-white/90 border-b border-slate-200/70 sm:px-0 px-4 py-3 flex-wrap items-center justify-between gap-3 shrink-0 ${className}`}
    >
      {/* Trái: Tiêu đề + Nhóm huy hiệu số đếm */}
      <div className="flex items-center gap-3 flex-wrap">
        <h2 className="text-lg md:text-xl font-bold tracking-tight text-slate-900">
          Đơn hàng
        </h2>

        {!onViewChange && (
          <div className="flex items-center gap-1.5 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 font-medium">
              Chờ: <strong className="font-semibold text-slate-900 tabular-nums">{counts.accepted}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 font-medium">
              Đang làm: <strong className="font-semibold text-sky-900 tabular-nums">{counts.preparing}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-[#1B6B56] font-medium border-0">
              Sẵn sàng: <strong className="font-semibold text-[#1B6B56] tabular-nums">{counts.ready}</strong>
            </span>
          </div>
        )}

        {onViewChange && (
          <div className="h-10 flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/60 text-xs font-semibold gap-1">
            <button
              type="button"
              onClick={() => onViewChange("queue")}
              className={`h-8 flex items-center gap-1.5 px-3.5 rounded-lg transition-all ${
                view === "queue"
                  ? "bg-white text-slate-900 shadow-none font-semibold"
                  : "text-slate-500 hover:text-slate-800 font-medium"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Hàng đợi</span>
            </button>

            <button
              type="button"
              onClick={() => onViewChange("history")}
              className={`h-8 flex items-center gap-1.5 px-3.5 rounded-lg transition-all ${
                view === "history"
                  ? "bg-white text-slate-900 shadow-none font-semibold"
                  : "text-slate-500 hover:text-slate-800 font-medium"
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Lịch sử</span>
              {historyCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded-full text-[11px] font-medium leading-none tabular-nums">
                  {historyCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onViewChange("exceptions")}
              className={`h-8 flex items-center gap-1.5 px-3.5 rounded-lg transition-all ${
                view === "exceptions"
                  ? "bg-white text-rose-700 shadow-none font-semibold"
                  : "text-slate-500 hover:text-slate-800 font-medium"
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Thanh toán</span>
              {counts.paymentException > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 bg-rose-100 text-rose-700 rounded-full text-[11px] font-semibold leading-none tabular-nums">
                  {counts.paymentException}
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Phải: Cụm nút thao tác nhanh */}
      <div className="flex items-center gap-2">
        <a
          href="/kitchen/display"
          target="_blank"
          rel="noopener noreferrer"
          data-testid="open-kitchen-display-link"
          className="h-10 flex items-center gap-2 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-sm font-medium text-slate-700 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B56]"
          title="Màn hình bếp"
        >
          <Tv className="w-4 h-4 text-[#1B6B56]" aria-hidden="true" />
          <span>Màn hình bếp</span>
        </a>

        {onToggleSound && (
          <button
            type="button"
            onClick={onToggleSound}
            className={`h-10 flex items-center gap-2 px-4 rounded-xl border text-sm font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B56] ${
              isSoundEnabled
                ? "border-slate-200 bg-white hover:bg-slate-50 text-slate-800"
                : "border-slate-200 bg-slate-100 hover:bg-slate-200/70 text-slate-500"
            }`}
            title={isSoundEnabled ? "Tắt âm thông báo" : "Bật âm thông báo"}
          >
            {isSoundEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
            <span>{isSoundEnabled ? "Âm thanh" : "Tắt tiếng"}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="h-10 flex items-center gap-2 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 transition-all disabled:opacity-50"
          title="Làm mới & kiểm tra đơn mới"
        >
          <RefreshCw
            className={`w-4 h-4 text-slate-600 ${isLoading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>{isLoading ? "Đang tải..." : "Làm mới"}</span>
        </button>
      </div>
    </div>
  );
};
