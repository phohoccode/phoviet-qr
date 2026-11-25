'use client';

import React from 'react';
import { AlertCircle, Info } from 'lucide-react';
import type { KitchenLine } from './types';
import { isAllergyNote } from './types';

interface KitchenItemLineProps {
  line: KitchenLine;
  isSingleTicket?: boolean;
  className?: string;
}

/**
 * KitchenItemLine — Hiển thị một món ăn trong phiếu chế biến KDS.
 * Chuẩn thiết kế mới:
 * - Hộp số lượng phân biệt rõ: qty >= 2 dùng màu tối/sáng tương phản cao, qty = 1 dùng màu nền nhẹ.
 * - Tên món lớn (16-17px), in đậm rõ ràng, dễ đọc từ xa.
 * - Ghi chú món có dải viền màu cảnh báo (vàng hổ phách hoặc đỏ dị ứng) với icon biểu tượng.
 */
const KitchenItemLineComponent: React.FC<KitchenItemLineProps> = ({
  line,
  isSingleTicket = false,
  className = '',
}) => {
  const isAllergy = isAllergyNote(line.note);
  const isHighQty = line.quantity >= 2;

  const qtyBoxClass = isHighQty
    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700';

  return (
    <div className={`py-3 first:pt-0 last:pb-0 ${className}`}>
      <div className="flex items-start gap-3">
        {/* Số lượng món nổi bật dạng hộp font mono tabular */}
        <span
          className={`min-w-[34px] text-center px-2 py-0.5 rounded-md font-mono tabular-nums font-bold shrink-0 leading-normal select-none ${
            isSingleTicket ? 'text-base sm:text-lg min-w-[40px] py-1' : 'text-sm'
          } ${qtyBoxClass}`}
          aria-label={`Số lượng ${line.quantity}`}
        >
          {line.quantity}×
        </span>

        {/* Thông tin món ăn, size, topping và ghi chú tinh tế bên dưới */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-2">
            <p
              className={`${
                isSingleTicket ? 'text-lg sm:text-xl' : 'text-[16px] sm:text-[17px]'
              } font-semibold text-slate-900 dark:text-white leading-snug break-words`}
            >
              {line.name}
            </p>
            {line.variantName && (
              <span className="inline-flex items-center text-xs font-medium text-[#1D725E] bg-[#E8F4F0] px-1.5 py-0.5 rounded border border-[#C6E7DC]">
                {line.variantName}
              </span>
            )}
          </div>

          {/* Danh sách topping */}
          {line.toppings && line.toppings.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {line.toppings.map((topping, idx) => (
                <span
                  key={`${topping}-${idx}`}
                  className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/70"
                >
                  + {topping}
                </span>
              ))}
            </div>
          )}

          {/* Ghi chú món ăn */}
          {line.note && (
            <div
              className={`mt-2 flex items-start gap-1.5 text-xs font-medium ${
                isAllergy
                  ? 'text-red-900 dark:text-red-200 bg-red-50/90 dark:bg-red-500/10 border-l-2 border-red-500 text-[#C43D35]'
                  : 'text-amber-900 dark:text-amber-200 bg-amber-50/90 dark:bg-amber-500/10 border-l-2 border-amber-500 text-[#8A4D00]'
              } px-2.5 py-1.5 rounded-r-md leading-relaxed`}
            >
              {isAllergy ? (
                <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <Info className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>Ghi chú: {line.note}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const KitchenItemLine = React.memo(KitchenItemLineComponent);
