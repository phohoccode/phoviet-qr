'use client';

import React from 'react';
import { Check } from 'lucide-react';

interface KitchenEmptyStateProps {
  className?: string;
}

/**
 * KitchenEmptyState — Trạng thái khi không có đơn nào đang chế biến (KDS Redesign).
 * Tối giản, thanh lịch, hỗ trợ cả Light & Dark mode.
 */
export const KitchenEmptyState: React.FC<KitchenEmptyStateProps> = ({
  className = '',
}) => {
  return (
    <div
      data-testid="kds-empty-state"
      className={`col-span-full flex flex-col items-center justify-center p-8 sm:p-10 text-center select-none bg-white border border-[#E9ECEA] rounded-2xl max-w-lg mx-auto my-12 shadow-xs ${className}`}
    >
      <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-3 shadow-xs">
        <Check className="w-6 h-6" strokeWidth={2.5} aria-hidden="true" />
      </div>

      <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
        Tất cả phiếu đã hoàn thành
      </h2>

      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-sm leading-relaxed">
        Chưa có đơn đang chế biến. Đang chờ nhân viên điều phối nhận đơn. Hệ thống tự động cập nhật khi có đơn mới từ quầy POS.
      </p>

      <div className="mt-4 inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300 text-center">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" aria-hidden="true" />
        <span>Tự động cập nhật khi có đơn mới</span>
      </div>
    </div>
  );
};
