'use client';

import React from 'react';
import type { KitchenLine } from './types';
import { isAllergyNote } from './types';

interface KitchenItemLineProps {
  line: KitchenLine;
  isSingleTicket?: boolean;
  className?: string;
}

/**
 * KitchenItemLine — Hiển thị một món ăn trong phiếu chế biến KDS (Minimal Kitchen Ticket).
 * - Số lượng nổi bật với nhãn xanh mềm mại (soft-green label), ví dụ: "2×", "9×".
 * - Tên món in đậm, dễ đọc, tự xuống dòng tự nhiên.
 * - Ghi chú món ăn hiển thị trực tiếp bên dưới dạng chữ tinh tế "Ghi chú: ...", không đóng hộp cam lớn, không icon.
 */
export const KitchenItemLine: React.FC<KitchenItemLineProps> = ({
  line,
  isSingleTicket = false,
  className = '',
}) => {
  const isAllergy = isAllergyNote(line.note);

  return (
    <div className={`py-2 first:pt-0 last:pb-0 ${className}`}>
      <div className="flex items-start gap-2.5">
        {/* Số lượng món nổi bật dạng nhãn xanh mềm mại (soft-green) */}
        <span
          className={`inline-flex items-center justify-center ${
            isSingleTicket
              ? 'min-w-[36px] px-2 py-1 text-base sm:text-lg'
              : 'min-w-[28px] sm:min-w-[32px] px-1.5 py-0.5 text-sm sm:text-base'
          } rounded bg-[#E8F4F0] text-[#1D725E] font-bold border border-[#C6E7DC] shrink-0 tabular-nums leading-none select-none`}
          aria-label={`Số lượng ${line.quantity}`}
        >
          {line.quantity}×
        </span>

        {/* Thông tin món ăn, size, topping và ghi chú tinh tế bên dưới */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-1.5">
            <h4
              className={`${
                isSingleTicket ? 'text-lg sm:text-xl' : 'text-sm sm:text-base'
              } font-bold text-[#17221D] leading-snug break-words`}
            >
              {line.name}
            </h4>
            {line.variantName && (
              <span className="text-[11px] sm:text-xs font-medium text-[#1D725E] bg-[#E8F4F0] px-1.5 py-0.5 rounded border border-[#C6E7DC]">
                {line.variantName}
              </span>
            )}
          </div>

          {/* Danh sách topping */}
          {line.toppings && line.toppings.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1">
              {line.toppings.map((topping, idx) => (
                <span
                  key={`${topping}-${idx}`}
                  className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-[#F5F6F4] text-[#55605C] border border-[#E5EAE6]"
                >
                  + {topping}
                </span>
              ))}
            </div>
          )}

          {/* Ghi chú món: Chữ tinh tế trực tiếp bên dưới món, không icon, không hộp cam lớn */}
          {line.note && (
            <div
              className={`mt-1 text-xs leading-normal break-words ${
                isAllergy ? 'text-[#C43D35] font-semibold' : 'text-[#8A4D00] font-medium'
              }`}
            >
              <span>Ghi chú: {line.note}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
