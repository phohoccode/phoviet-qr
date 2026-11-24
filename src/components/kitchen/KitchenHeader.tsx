"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { Maximize2, Minimize2, Volume2, VolumeX } from "lucide-react";
import type { ConnectionMode } from "@/features/realtime/types";
import { KitchenConnectionBadge } from "./KitchenConnectionBadge";
import { useSound } from "@/hooks/use-sound";

export interface KitchenHeaderProps {
  orderCount: number;
  totalPortions?: number;
  connectionMode: ConnectionMode;
  isStale?: boolean;
  storeName?: string;
  isSoundEnabled?: boolean;
  onToggleSound?: () => void;
  className?: string;
}

/**
 * KitchenHeader — Thanh Header KDS Minimal Modern Flat UI.
 * - Header cao 56–58px, phẳng, không shadow, không card bao quanh.
 * - Trái: Logo bếp + "BẾP PHỞ VIỆT" + status dot trạng thái kết nối.
 * - Phải: "x phiếu" + "y phần món" + đồng hồ (không nền, không viền) + icon âm thanh + icon toàn màn hình.
 */
export const KitchenHeader: React.FC<KitchenHeaderProps> = ({
  orderCount,
  totalPortions = 0,
  connectionMode,
  isStale = false,
  storeName = "Bếp Phở Việt",
  isSoundEnabled: propSoundEnabled,
  onToggleSound,
  className = "",
}) => {
  const [currentTime, setCurrentTime] = useState<string>("00:00:00");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Tích hợp Sound Manager
  const sound = useSound();
  const isSoundActive =
    propSoundEnabled !== undefined ? propSoundEnabled : sound.isEnabled;
  const handleToggleSound = onToggleSound ?? sound.toggleSound;

  // Cập nhật đồng hồ thời gian thực mỗi giây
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

  // Theo dõi trạng thái toàn màn hình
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
      // Bỏ qua nếu bị hạn chế quyền
    }
  };

  return (
    <header
      className={`bg-white border-b border-slate-200 px-4 py-2 sm:px-6 min-h-14 flex-wrap flex items-center justify-between shrink-0 z-20 select-none ${className}`}
    >
      {/* 1. Trái: Logo bếp + BẾP PHỞ VIỆT + Trạng thái kết nối */}
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 mr-6">
        <div className="w-8 h-8 rounded-lg overflow-hidden bg-white flex items-center justify-center shrink-0">
          <Image
            src="/icons/kitchen-192.png"
            alt="Logo Bếp Phở Việt"
            width={32}
            height={32}
            className="w-full h-full object-cover"
            priority
          />
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <span className="text-sm sm:text-[15px] font-bold tracking-tight text-slate-900 uppercase">
            BẾP PHỞ VIỆT
          </span>
          <span className="sr-only">BẾP</span>
          <span className="sr-only">Phở Việt</span>
          <span className="sr-only">
            Quầy Pha Chế &amp; Bếp · Màn hình chế biến
          </span>

          <KitchenConnectionBadge mode={connectionMode} isStale={isStale} />
        </div>
      </div>

      <div className="flex items-center gap-2">
        {/* Icon bật/tắt âm thanh (Icon-only, có tooltip) */}
        <button
          type="button"
          onClick={handleToggleSound}
          title={isSoundActive ? "Tắt âm thanh" : "Bật âm thanh"}
          aria-label={isSoundActive ? "Tắt âm thanh" : "Bật âm thanh"}
          className="w-8 h-8 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          {isSoundActive ? (
            <Volume2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
          ) : (
            <VolumeX className="w-4 h-4 text-slate-400" aria-hidden="true" />
          )}
        </button>

        {/* Nút Toàn màn hình (Icon-only, có tooltip) */}
        <button
          type="button"
          onClick={toggleFullscreen}
          title={isFullscreen ? "Thu nhỏ cửa sổ" : "Toàn màn hình"}
          aria-label={isFullscreen ? "Thu nhỏ" : "Toàn màn hình"}
          className="w-8 h-8 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          {isFullscreen ? (
            <Minimize2 className="w-4 h-4 text-slate-600" aria-hidden="true" />
          ) : (
            <Maximize2 className="w-4 h-4 text-slate-600" aria-hidden="true" />
          )}
        </button>
      </div>
    </header>
  );
};
