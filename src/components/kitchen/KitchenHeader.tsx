"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import {
  Maximize2,
  Minimize2,
  ChefHat,
  Clock,
  UtensilsCrossed,
} from "lucide-react";
import type { ConnectionMode } from "@/features/realtime/types";
import { KitchenConnectionBadge } from "./KitchenConnectionBadge";

interface KitchenHeaderProps {
  orderCount: number;
  totalPortions?: number;
  connectionMode: ConnectionMode;
  isStale?: boolean;
  className?: string;
}

/**
 * KitchenHeader — Thanh Header màn hình Bếp đồng bộ Design Language POS Admin (B04).
 * - Nền trắng tinh tế, viền subtle border #E9ECEA.
 * - Bên trái: Logo thương hiệu Phở Việt, Nhãn BẾP, Phụ đề Màn hình chế biến.
 * - Ở giữa: Thẻ đếm đơn đang làm (#EBF3FB info), tổng phần món (#E8F4F0 brand), đồng hồ thực (#F7F8F7).
 * - Bên phải: Badge kết nối Supabase Realtime chuẩn token Admin và nút Toàn màn hình.
 * - Hoàn toàn thụ động (Passive Display): Không chứa menu điều hướng hoặc các nút nhận/hủy đơn.
 */
export const KitchenHeader: React.FC<KitchenHeaderProps> = ({
  orderCount,
  totalPortions,
  connectionMode,
  isStale = false,
  className = "",
}) => {
  const [currentTime, setCurrentTime] = useState<string>("");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Cập nhật đồng hồ số mỗi giây
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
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

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Trình duyệt có thể chặn fullscreen nếu không từ direct user gesture
    }
  };

  return (
    <header
      className={`w-full h-14 sm:h-16 bg-white border-b border-[#E5EAE6] px-4 sm:px-6 flex items-center justify-between gap-3 sm:gap-6 text-[#17221D] shrink-0 select-none z-10 ${className}`}
    >
      {/* 1. Bên trái: Logo thương hiệu + BẾP / Phở Việt + Tiêu đề Màn hình chế biến */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-white border border-[#E5EAE6] overflow-hidden flex items-center justify-center shrink-0">
          <Image
            src="/brand/logo.png"
            alt="Phở Việt"
            width={40}
            height={40}
            className="w-full h-full object-cover"
            priority
          />
        </div>

        <div>
          <div className="flex items-center gap-1.5 leading-none">
            <span className="px-1.5 py-0.5 rounded bg-[#E8F4F0] text-[#1D725E] text-[10px] font-bold uppercase tracking-wider border border-[#C6E7DC]">
              Bếp Phở Việt
            </span>
          </div>
          <h1 className="text-sm sm:text-base font-extrabold text-[#17221D] leading-tight tracking-tight mt-0.5">
            Màn hình chế biến
          </h1>
        </div>
      </div>

      {/* 3. Bên phải: Trạng thái kết nối & Toàn màn hình */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <KitchenConnectionBadge mode={connectionMode} isStale={isStale} />

        <button
          type="button"
          onClick={toggleFullscreen}
          className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg bg-white hover:bg-[#F5F6F4] active:bg-[#EAECE9] text-xs font-semibold text-[#17221D] border border-[#E5EAE6] transition-colors flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] cursor-pointer"
          title={isFullscreen ? "Thu nhỏ cửa sổ" : "Bật toàn màn hình TV"}
          aria-label={isFullscreen ? "Thu nhỏ" : "Toàn màn hình"}
        >
          {isFullscreen ? (
            <>
              <Minimize2
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#68746D]"
                aria-hidden="true"
              />
              <span className="hidden xl:inline">Thu nhỏ</span>
            </>
          ) : (
            <>
              <Maximize2
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#68746D]"
                aria-hidden="true"
              />
              <span className="hidden xl:inline">Toàn màn hình</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
};
