'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { Maximize2, Minimize2, ChefHat, Clock } from 'lucide-react';
import type { ConnectionMode } from '@/features/realtime/types';
import { KitchenConnectionBadge } from './KitchenConnectionBadge';

interface KitchenHeaderProps {
  orderCount: number;
  connectionMode: ConnectionMode;
  isStale?: boolean;
  className?: string;
}

export const KitchenHeader: React.FC<KitchenHeaderProps> = ({
  orderCount,
  connectionMode,
  isStale = false,
  className = '',
}) => {
  const [currentTime, setCurrentTime] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Cập nhật đồng hồ số mỗi giây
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

  // Lắng nghe thay đổi Fullscreen API của trình duyệt
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Browser policy could prevent non-user-gesture fullscreen
    }
  };

  return (
    <header
      className={`w-full bg-white border-b border-[#E9ECEA] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-[#1D2522] shrink-0 select-none shadow-xs ${className}`}
    >
      {/* 1. Brand Logo + Tên Bếp */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#E8F4F0] border border-[#C6E7DC] overflow-hidden flex items-center justify-center text-[#1D725E] font-black text-lg shadow-xs shrink-0">
          <Image
            src="/brand/logo.png"
            alt="Phở Việt"
            width={44}
            height={44}
            className="w-full h-full object-cover"
            priority
          />
        </div>

        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base sm:text-lg font-black text-[#1D2522] tracking-wide uppercase leading-tight">
              Phở Việt
            </h1>
            <span className="px-2 py-0.5 rounded-md bg-[#1D725E] text-white text-[11px] font-extrabold uppercase tracking-wider border border-[#35977D]/60">
              KDS Bếp
            </span>
          </div>
          <p className="text-[11px] text-[#727B77] mt-0.5 hidden sm:block">
            Màn hình hiển thị đơn chế biến
          </p>
        </div>
      </div>

      {/* 2. Số lượng đơn đang làm & Đồng hồ giờ */}
      <div className="flex items-center gap-3 sm:gap-5">
        {/* Số đơn đang chế biến nổi bật */}
        <div
          data-testid="kds-order-count-badge"
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#E8F4F0] border border-[#C6E7DC] text-[#1D725E] shadow-xs"
        >
          <ChefHat className="w-4 h-4 text-[#1D725E]" aria-hidden="true" />
          <span className="text-xs sm:text-sm font-bold text-[#1D725E]">Đang làm:</span>
          <span className="text-base sm:text-lg font-black text-[#1D725E]">{orderCount}</span>
        </div>

        {/* Đồng hồ số thời gian thực */}
        {currentTime && (
          <div className="hidden md:flex items-center gap-1.5 text-xs sm:text-sm font-mono font-bold text-[#1D2522] bg-[#F7F8F7] px-3 py-1.5 rounded-xl border border-[#E9ECEA]">
            <Clock className="w-3.5 h-3.5 text-[#1D725E]" aria-hidden="true" />
            <span>{currentTime}</span>
          </div>
        )}
      </div>

      {/* 3. Trạng thái kết nối mạng & Nút Toàn màn hình */}
      <div className="flex items-center gap-2.5">
        <KitchenConnectionBadge mode={connectionMode} isStale={isStale} />

        <button
          type="button"
          onClick={toggleFullscreen}
          className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-[#F7F8F7] hover:bg-[#E9ECEA] active:scale-95 text-xs font-semibold text-[#1D2522] border border-[#E9ECEA] transition-all flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D]"
          title={isFullscreen ? 'Thu nhỏ cửa sổ' : 'Bật toàn màn hình TV'}
          aria-label={isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
        >
          {isFullscreen ? (
            <>
              <Minimize2 className="w-4 h-4 text-[#727B77]" aria-hidden="true" />
              <span className="hidden xl:inline">Thu nhỏ</span>
            </>
          ) : (
            <>
              <Maximize2 className="w-4 h-4 text-[#727B77]" aria-hidden="true" />
              <span className="hidden xl:inline">Toàn màn hình</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
};
