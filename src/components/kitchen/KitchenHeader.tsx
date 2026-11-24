'use client';

import React, { useState, useEffect } from 'react';
import { Maximize2, Minimize2, ArrowRight } from 'lucide-react';
import type { ConnectionMode } from '@/features/realtime/types';
import { KitchenConnectionBadge } from './KitchenConnectionBadge';

export interface KitchenHeaderProps {
  orderCount: number;
  totalPortions?: number;
  connectionMode: ConnectionMode;
  isStale?: boolean;
  storeName?: string;
  className?: string;
}

/**
 * KitchenHeader — Thanh Header KDS tối giản, tinh gọn (khớp 100% ảnh giao diện người dùng).
 * - Trái: Icon thương hiệu, nhãn BẾP PHỞ VIỆT, phân hệ Quầy Pha Chế & Bếp, trạng thái Trực tuyến.
 * - Phải: Thứ tự ưu tiên Trái sang phải, số lượng Đang làm, Tổng phần món, Đồng hồ thời gian thực và Nút Toàn màn hình.
 * - Đơn giản, không tích hợp nút âm thanh hay các nút thừa thãi.
 */
export const KitchenHeader: React.FC<KitchenHeaderProps> = ({
  orderCount,
  totalPortions = 0,
  connectionMode,
  isStale = false,
  storeName = 'Bếp Phở Việt',
  className = '',
}) => {
  const [currentTime, setCurrentTime] = useState<string>('00:00:00');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Cập nhật đồng hồ thời gian thực mỗi giây
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Theo dõi trạng thái toàn màn hình
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () =>
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Bỏ qua nếu bị hạn chế quyền
    }
  };

  return (
    <header
      className={`bg-white border-b border-slate-200 px-4 lg:px-6 h-[52px] flex items-center justify-between shrink-0 z-20 select-none ${className}`}
    >
      {/* 1. Trái: Nhận diện thương hiệu tối giản + Trạng thái kết nối */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="w-8 h-8 rounded-lg bg-slate-900 flex items-center justify-center text-white shrink-0 shadow-xs">
          <svg
            className="w-4 h-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 11h16a1 1 0 0 1 1 1v.5a7.5 7.5 0 0 1-7.5 7.5h-3A7.5 7.5 0 0 1 3 12.5V12a1 1 0 0 1 1-1Z" />
            <path d="M8 7V4" />
            <path d="M12 7V3" />
            <path d="M16 7V4" />
          </svg>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-sm sm:text-[15px] font-bold tracking-tight text-slate-900 uppercase">
            BẾP · {storeName}
          </span>
          <span className="hidden">Phở Việt</span>

          <span className="hidden md:inline-block h-4 w-[1px] bg-slate-200" />

          <span className="hidden md:inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-md bg-slate-100 text-slate-600 border border-slate-200/80">
            Quầy Pha Chế &amp; Bếp · Màn hình chế biến
          </span>

          <KitchenConnectionBadge mode={connectionMode} isStale={isStale} />
        </div>
      </div>

      {/* 2. Phải: Thứ tự ưu tiên + Thống kê + Đồng hồ thời gian thực + Nút Toàn màn hình */}
      <div className="flex items-center gap-2.5 sm:gap-3 lg:gap-3.5 shrink-0">
        {/* Chỉ dẫn thứ tự ưu tiên FIFO */}
        <div className="hidden xl:flex items-center gap-1.5 text-xs font-medium text-slate-500">
          <span>Thứ tự ưu tiên: Trái sang phải</span>
          <ArrowRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
        </div>

        {/* Badges thống kê */}
        <div className="hidden sm:flex items-center gap-1.5">
          <span
            data-testid="kds-order-count-badge"
            className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md bg-[#EBF3FB] text-[#1D528A] border border-[#cfe2f5] tabular-nums"
          >
            Đang làm: {orderCount}
          </span>
          <span
            data-testid="kds-total-portions-badge"
            className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md bg-[#E8F4F0] text-[#1D725E] border border-[#c6e7dc] tabular-nums"
          >
            Tổng phần món: {totalPortions}
          </span>
        </div>

        <span className="hidden sm:inline-block h-4 w-[1px] bg-slate-200" />

        {/* Đồng hồ số trực tiếp */}
        <div
          id="live-clock"
          className="font-mono tabular-nums text-sm font-semibold text-slate-800 bg-slate-50 px-2.5 py-1 rounded-md border border-slate-200/90"
        >
          {currentTime}
        </div>

        {/* Nút Toàn màn hình */}
        <button
          type="button"
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Thu nhỏ cửa sổ' : 'Toàn màn hình'}
          aria-label={isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
          className="h-8 px-2.5 sm:px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 flex items-center gap-1.5 text-xs font-medium"
        >
          {isFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
          )}
          <span>Toàn màn hình</span>
        </button>
      </div>
    </header>
  );
};
