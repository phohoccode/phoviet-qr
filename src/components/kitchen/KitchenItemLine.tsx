'use client';

import React from 'react';
import { AlertCircle, StickyNote } from 'lucide-react';
import type { KitchenLine } from './types';
import { isAllergyNote } from './types';

interface KitchenItemLineProps {
  line: KitchenLine;
  isSingleTicket?: boolean;
  emphasizeModifiers?: boolean;
  className?: string;
}

/**
 * KitchenItemLine — Hiển thị dòng món cỡ chữ cực lớn, độ tương phản cao trên Zero-Touch KDS:
 * - Số lượng lớn in đậm dễ đọc từ xa.
 * - Tên món cỡ chữ to, rõ nét, không chứa giá tiền.
 * - Ghi chú khách hàng làm nổi bật tuyệt đối bằng nền vàng/đỏ nhạt và chữ in đậm dưới từng món.
 */
const KitchenItemLineComponent: React.FC<KitchenItemLineProps> = ({
  line,
  isSingleTicket = false,
  emphasizeModifiers = false,
  className = '',
}) => {
  const isAllergy = isAllergyNote(line.note);
  const isHighQty = line.quantity >= 2;

  const qtyBoxClass = isHighQty
    ? 'bg-[#35977D] text-white border border-[#2B836B]'
    : 'bg-[#E8F4F0] text-[#1D725E] border border-[#C6E7DC]';

  return (
    <div className={`py-2.5 sm:py-3 first:pt-0 last:pb-0 min-w-0 ${className}`}>
      <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
        {/* Số lượng món nổi bật cỡ chữ lớn */}
        <span
          className={`min-w-[40px] sm:min-w-[44px] text-center px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg font-mono tabular-nums font-extrabold shrink-0 leading-tight select-none ${
            isSingleTicket ? 'text-lg sm:text-2xl sm:min-w-[52px] sm:py-1.5' : 'text-base sm:text-xl'
          } ${qtyBoxClass}`}
          aria-label={`Số lượng ${line.quantity}`}
        >
          {line.quantity}×
        </span>

        {/* Tên món to đậm + biến thể + topping + GHI CHÚ NỔI BẬT */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2 min-w-0">
            <p
              className={`${
                isSingleTicket ? 'text-xl sm:text-3xl' : 'text-lg sm:text-2xl'
              } font-extrabold text-slate-900 leading-tight break-words [overflow-wrap:anywhere] min-w-0`}
            >
              {line.name}
            </p>
            {line.variantName && (
              <span
                className={`inline-flex items-center font-bold text-[#1D725E] bg-[#E8F4F0] px-2 py-0.5 rounded-md border border-[#C6E7DC] max-w-full truncate ${
                  emphasizeModifiers ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'
                }`}
              >
                {line.variantName}
              </span>
            )}
          </div>

          {/* Danh sách topping / món thêm */}
          {line.toppings && line.toppings.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-1.5 min-w-0">
              {line.toppings.map((topping, idx) => (
                <span
                  key={`${topping}-${idx}`}
                  className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold max-w-full truncate ${
                    emphasizeModifiers
                      ? 'text-sm sm:text-base bg-amber-50 text-amber-900 border border-amber-200'
                      : 'text-xs sm:text-sm bg-slate-100 text-slate-700 border border-slate-200'
                  }`}
                >
                  + {topping}
                </span>
              ))}
            </div>
          )}

          {/* Ghi chú của khách làm nổi bật tuyệt đối dưới từng món */}
          {line.note && (
            <div
              className={`mt-2 flex items-start gap-2 text-xs sm:text-base font-extrabold min-w-0 ${
                isAllergy
                  ? 'bg-red-100/95 border-l-4 border-red-600 text-[#C43D35]'
                  : 'bg-amber-100/95 border-l-4 border-amber-500 text-[#8A4D00]'
              } px-2.5 sm:px-3 py-1.5 rounded-r-lg leading-snug`}
            >
              {isAllergy ? (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <StickyNote className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span className="min-w-0 break-words [overflow-wrap:anywhere]">Ghi chú: {line.note}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const KitchenItemLine = React.memo(KitchenItemLineComponent);
