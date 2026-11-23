'use client';

import React from 'react';
import type { KitchenLine } from './types';
import { AlertCircle } from 'lucide-react';

interface KitchenItemLineProps {
  line: KitchenLine;
  className?: string;
}

export const KitchenItemLine: React.FC<KitchenItemLineProps> = ({
  line,
  className = '',
}) => {
  return (
    <div className={`py-2.5 sm:py-3.5 first:pt-0 last:pb-0 ${className}`}>
      <div className="flex items-start gap-3 sm:gap-4">
        {/* Số lượng nổi bật với tương phản cao */}
        <div
          className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-[#E8F4F0] text-[#1D725E] font-black text-lg sm:text-2xl flex items-center justify-center shrink-0 border border-[#A7D7C7] shadow-xs select-none"
          aria-label={`Số lượng ${line.quantity}`}
        >
          {line.quantity}×
        </div>

        {/* Thông tin món ăn, size, topping và ghi chú chế biến */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-2">
            <h4 className="text-base sm:text-lg lg:text-xl font-bold text-[#1D2522] leading-tight break-words">
              {line.name}
            </h4>
            {line.variantName && (
              <span className="text-xs sm:text-sm font-semibold text-[#1D725E] bg-[#E8F4F0] px-2 py-0.5 rounded-md border border-[#C6E7DC]">
                {line.variantName}
              </span>
            )}
          </div>

          {/* Danh sách topping */}
          {line.toppings && line.toppings.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {line.toppings.map((topping, idx) => (
                <span
                  key={`${topping}-${idx}`}
                  className="inline-flex items-center px-2 py-0.5 rounded-md text-xs sm:text-sm font-medium bg-[#F3F4F6] text-[#374151] border border-[#E5E7EB]"
                >
                  + {topping}
                </span>
              ))}
            </div>
          )}

          {/* Ghi chú riêng cho món này (bếp cần chú ý đặc biệt) */}
          {line.note && (
            <div className="mt-1.5 px-2.5 py-1 rounded-lg bg-[#FEF3C7]/60 border border-[#F59E0B] text-[#92400E] text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-xs">
              <AlertCircle className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
              <span className="leading-tight">Ghi chú: {line.note}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
