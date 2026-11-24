'use client';

import React from 'react';
import { ChefHat, Loader2, ArrowRight, CheckCircle2 } from 'lucide-react';

export interface ClaimNextButtonProps {
  hasAcceptedOrders: boolean;
  isClaiming: boolean;
  onClaimNext: () => Promise<void>;
  waitingCount?: number;
  nextTicket?: string;
  className?: string;
}

/**
 * ClaimNextButton — Smart Slim FIFO Banner cho hàng đợi chế biến của Chủ quán (P3-G02).
 * - Khi có đơn chờ: Banner xanh ngọc tinh gọn 1 dòng với thông tin số đơn chờ và nút nhận đơn theo thứ tự FIFO
 * - Khi không có đơn chờ: Thu gọn cực mỏng nhẹ nhàng, thông báo hàng đợi thông thoáng, tiết kiệm tối đa diện tích dọc
 */
export const ClaimNextButton: React.FC<ClaimNextButtonProps> = ({
  hasAcceptedOrders,
  isClaiming,
  onClaimNext,
  waitingCount = 1,
  nextTicket,
  className = '',
}) => {
  if (hasAcceptedOrders) {
    return (
      <div
        className={`bg-emerald-50/90 border border-emerald-200/90 rounded-xl px-3.5 py-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${className}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
            <ChefHat className="w-4 h-4" />
          </span>
          <p className="text-xs text-emerald-950 truncate">
            <strong className="font-bold">Có {waitingCount > 0 ? waitingCount : 1} đơn đang chờ</strong>
            <span className="text-emerald-700 hidden sm:inline"> — Tự động ưu tiên đơn đặt trước để đảm bảo công bằng</span>
          </p>
        </div>

        <button
          type="button"
          disabled={isClaiming}
          onClick={onClaimNext}
          className={`shrink-0 w-full sm:w-auto flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white text-xs font-semibold shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
            isClaiming ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
          }`}
          aria-label="Nhận đơn tiếp theo trong hàng đợi chế biến"
        >
          {isClaiming ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-white" aria-hidden="true" />
              <span>Đang tiếp nhận...</span>
            </>
          ) : (
            <>
              <span>Nhận đơn tiếp theo{nextTicket ? ` (${nextTicket})` : ''}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      className={`bg-slate-100/80 border border-slate-200/70 rounded-xl px-3.5 py-1.5 flex items-center justify-between text-xs text-slate-500 ${className}`}
    >
      <div className="flex items-center gap-2">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
        <span>
          Chế biến theo thứ tự: <strong className="font-semibold text-slate-600">Hiện không có đơn chờ bếp</strong>
        </span>
      </div>
      <span className="text-[11px] text-slate-400">Hàng đợi thông thoáng</span>
    </div>
  );
};
