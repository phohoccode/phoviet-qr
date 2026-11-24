"use client";

import React from "react";
import { RefreshCw, Tv, Volume2, VolumeX } from "lucide-react";
import type { ConnectionViewState } from "@/components/realtime";

export interface QueueHeaderProps {
  counts: {
    accepted: number;
    preparing: number;
    ready: number;
    paymentException: number;
  };
  lastUpdated: Date | null;
  isLoading: boolean;
  onRefresh: () => void;
  connectionState?: ConnectionViewState;
  onRetryConnection?: () => void;
  isSoundEnabled?: boolean;
  onToggleSound?: () => void;
  className?: string;
}

/**
 * QueueHeader — Header thanh điều khiển cho Tab Đơn hàng (P3-G02).
 * - Hiển thị tiêu đề "Đơn hàng" và quy trình FIFO
 * - Các huy hiệu số đếm trạng thái: Chờ / Đang làm / Sẵn sàng (từ counts API)
 * - Nút làm mới, bật/tắt âm thanh thông báo và liên kết màn hình bếp
 */
export const QueueHeader: React.FC<QueueHeaderProps> = ({
  counts,
  isLoading,
  onRefresh,
  isSoundEnabled = true,
  onToggleSound,
  className = "",
}) => {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E9ECEA] ${className}`}
    >
      {/* Khối tiêu đề và số đếm */}
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#1D2522] leading-tight">
            Đơn hàng
          </h2>
        </div>

        {/* Nhóm huy hiệu số đếm toàn quán */}
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <span
            className="px-2.5 py-1 rounded-lg bg-[#F1F3F2] text-[#55605C] border border-[#E9ECEA]"
            title="Đơn đang chờ làm"
          >
            Chờ: <strong className="text-[#1D2522]">{counts.accepted}</strong>
          </span>
          <span
            className="px-2.5 py-1 rounded-lg bg-[#EBF3FB] text-[#1D528A] border border-[#D0E2F7]"
            title="Đơn đang được chế biến"
          >
            Đang làm: <strong>{counts.preparing}</strong>
          </span>
          <span
            className="px-2.5 py-1 rounded-lg bg-[#E8F4F0] text-[#165B4B] border border-[#C6E7DC]"
            title="Đơn đã sẵn sàng phục vụ"
          >
            Sẵn sàng: <strong>{counts.ready}</strong>
          </span>
          {counts.paymentException > 0 && (
            <span
              className="px-2.5 py-1 rounded-lg bg-[#FEF3F2] text-[#D92D20] border border-[#FECDCA]"
              title="Đơn thanh toán ngoại lệ cần đối soát"
            >
              Cần đối soát: <strong>{counts.paymentException}</strong>
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5 text-xs text-[#727B77]">
        {/* Liên kết mở Màn hình Bếp KDS TV (B01) */}
        <a
          href="/kitchen/display"
          target="_blank"
          rel="noopener noreferrer"
          className="h-9 px-3 rounded-xl bg-[#F7F8F7] hover:bg-[#E8F4F0] hover:text-[#1D725E] active:scale-95 text-xs font-semibold text-[#55605C] flex items-center gap-1.5 border border-[#E9ECEA] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
          aria-label="Mở màn hình bếp trong tab mới"
          title="Mở màn hình bếp"
          data-testid="open-kitchen-display-link"
        >
          <Tv className="w-3.5 h-3.5 text-[#35977D]" aria-hidden="true" />
          <span>Màn hình bếp</span>
        </a>

        {/* Nút bật/tắt âm thanh thông báo */}
        {onToggleSound && (
          <button
            type="button"
            onClick={onToggleSound}
            className={`h-9 px-2.5 rounded-xl transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] flex items-center gap-1.5 border active:scale-95 text-xs font-semibold ${
              isSoundEnabled
                ? "bg-[#E8F4F0] text-[#1D725E] border-[#C6E7DC] hover:bg-[#D5EFE7]"
                : "bg-[#F7F8F7] text-[#727B77] border-[#E9ECEA] hover:bg-[#E9ECEA]"
            }`}
            aria-label={isSoundEnabled ? "Tắt âm thanh thông báo" : "Bật âm thanh thông báo"}
            title={isSoundEnabled ? "Tắt âm thanh thông báo" : "Bật âm thanh thông báo"}
          >
            {isSoundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-[#1D725E]" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-[#88928E]" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {isSoundEnabled ? "Âm thanh" : "Tắt âm"}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="h-9 px-3 rounded-xl bg-[#F7F8F7] hover:bg-[#E9ECEA] active:scale-95 text-xs font-semibold text-[#1D725E] flex items-center gap-1.5 border border-[#E9ECEA] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] disabled:opacity-50"
          aria-label="Làm mới danh sách đơn hàng"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>{isLoading ? "Đang tải..." : "Làm mới"}</span>
        </button>
      </div>
    </div>
  );
};
