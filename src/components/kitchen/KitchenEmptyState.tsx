'use client';

import React from 'react';
import { ChefHat } from 'lucide-react';

interface KitchenEmptyStateProps {
  className?: string;
}

export const KitchenEmptyState: React.FC<KitchenEmptyStateProps> = ({
  className = '',
}) => {
  return (
    <div
      data-testid="kds-empty-state"
      className={`h-full min-h-[450px] flex flex-col items-center justify-center p-8 text-center text-[#727B77] rounded-3xl border-2 border-dashed border-[#CBD5E1] bg-white max-w-2xl mx-auto my-auto shadow-sm ${className}`}
    >
      <div className="w-20 h-20 rounded-full bg-[#E8F4F0] border border-[#C6E7DC] flex items-center justify-center text-[#1D725E] mb-5 shadow-xs">
        <ChefHat className="w-10 h-10" aria-hidden="true" />
      </div>

      <h3 className="text-xl sm:text-2xl font-black text-[#1D2522] leading-tight">
        Chưa có đơn đang chế biến
      </h3>

      <p className="text-sm sm:text-base text-[#727B77] mt-2 max-w-md font-medium leading-relaxed">
        Đang chờ nhân viên điều phối nhận đơn từ hàng đợi. Màn hình sẽ tự động hiển thị ngay khi có đơn mới.
      </p>

      <div className="mt-6 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E8F4F0] border border-[#C6E7DC] text-xs text-[#1D725E] font-semibold">
        <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse" />
        <span>Hệ thống KDS tự động cập nhật thời gian thực</span>
      </div>
    </div>
  );
};
