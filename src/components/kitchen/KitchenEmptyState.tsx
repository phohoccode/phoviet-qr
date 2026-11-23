'use client';

import React from 'react';
import { ChefHat } from 'lucide-react';

interface KitchenEmptyStateProps {
  className?: string;
}

/**
 * KitchenEmptyState — Trạng thái khi không có đơn nào đang chế biến (KDS B04).
 * Đồng bộ phong cách thẻ panel trắng nổi trên nền canvas xám của Admin POS.
 */
export const KitchenEmptyState: React.FC<KitchenEmptyStateProps> = ({
  className = '',
}) => {
  return (
    <div
      data-testid="kds-empty-state"
      className={`min-h-[380px] w-full max-w-lg flex flex-col items-center justify-center p-8 sm:p-10 text-center rounded-2xl border border-[#E9ECEA] bg-white mx-auto my-auto select-none ${className}`}
    >
      <div className="w-16 h-16 rounded-xl bg-[#E8F4F0] border border-[#C6E7DC] flex items-center justify-center text-[#1D725E] mb-4">
        <ChefHat className="w-8 h-8" aria-hidden="true" />
      </div>

      <h3 className="text-xl sm:text-2xl font-black text-[#17221D] leading-tight">
        Chưa có đơn đang chế biến
      </h3>

      <p className="text-xs sm:text-sm text-[#68746D] mt-2.5 max-w-sm font-medium leading-relaxed">
        Đang chờ nhân viên điều phối nhận đơn từ hàng đợi. Phiếu chế biến mới sẽ tự động hiển thị ngay theo thời gian thực.
      </p>

      <div className="mt-5 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F5F6F4] border border-[#E5EAE6] text-[11px] sm:text-xs font-semibold text-[#55605C]">
        <span className="w-2 h-2 rounded-full bg-[#1D725E] animate-pulse" aria-hidden="true" />
        <span>Hệ thống KDS tự động cập nhật thời gian thực</span>
      </div>
    </div>
  );
};
