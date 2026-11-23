'use client';

import React, { useState, useEffect } from 'react';
import type { KitchenOrder } from './types';
import { formatTicketNo, formatClaimedTime, isAllergyNote } from './types';
import { KitchenItemLine } from './KitchenItemLine';

interface KitchenTicketCardProps {
  order: KitchenOrder;
  isSingleTicket?: boolean;
  className?: string;
}

/**
 * KitchenTicketCard — Phiếu hiển thị đơn hàng chế biến tại Bếp (Minimal Kitchen Ticket).
 * - Bề mặt thẻ trắng phẳng #FFFFFF, viền trung tính tinh tế #E5EAE6, bo góc 14px, đệm trong 16px (p-4).
 * - Viền đỉnh mỏng 3px và màu thời gian chờ thể hiện mức độ khẩn cấp (xanh ngọc, hổ phách, đỏ).
 * - Số phiếu (#011) to rõ nhất (30–34px), in đậm nổi bật.
 * - Thông tin bàn ("Bàn 04") hiển thị dạng chữ semibold đơn giản, không huy hiệu hay icon vị trí.
 * - Giờ nhận: "Bắt đầu 22:59", không có icon đồng hồ.
 * - Thời gian trôi qua hiển thị chữ semibold thuần túy (không badge).
 * - Loại bỏ toàn bộ icon trang trí (clock, location, warning, note).
 * - Loại bỏ footer thẻ chứa ngày và tổng số phần món trùng lặp.
 */
export const KitchenTicketCard: React.FC<KitchenTicketCardProps> = ({
  order,
  isSingleTicket = false,
  className = '',
}) => {
  const isDineIn = order.type === 'dine_in';
  const ticketDisplay = formatTicketNo(order.ticketNo);

  // Cập nhật timer định kỳ (mỗi 10s) để đồng hồ trôi thời gian thực không cần reload
  const [, setTick] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setTick((prev) => prev + 1);
    }, 10000);
    return () => clearInterval(interval);
  }, []);

  const { timeStr, elapsedMinutes, elapsedLabel, tier } = formatClaimedTime(order.claimedAt);
  const isUrgent = elapsedMinutes >= 15 || tier === 'critical';
  const isAttention = tier === 'attention';
  const isAllergyOrder = isAllergyNote(order.note);

  // Màu chữ thời gian chờ theo mức độ khẩn cấp
  const elapsedColorClass = isUrgent
    ? 'text-[#C43D35]'
    : isAttention
      ? 'text-[#B76B12]'
      : 'text-[#68746D]';

  return (
    <article
      data-testid={`kds-ticket-${order.id}`}
      className={`bg-white border border-[#E5EAE6] rounded-[14px] p-4 flex flex-col justify-start relative overflow-hidden select-none transition-shadow hover:shadow-xs ${
        isSingleTicket ? 'w-full' : ''
      } ${className}`}
    >
      {/* 1. Viền đỉnh mỏng 3px thể hiện độ khẩn cấp (Thin 3px top border) */}
      <div
        className={`h-[3px] -mx-4 -mt-4 mb-3 shrink-0 ${
          isUrgent
            ? 'bg-[#C43D35]'
            : isAttention
              ? 'bg-[#B76B12]'
              : 'bg-[#087F5B]'
        }`}
        aria-hidden="true"
      />

      {/* 2. Header của Ticket: Số phiếu lớn (30-34px) + Bàn dạng chữ thuần */}
      <div className="pb-2.5 border-b border-[#F0F2F1]">
        <div className="flex items-baseline justify-between gap-2">
          {/* Số phiếu to đậm rõ ràng nhất */}
          <span
            className={`${
              isSingleTicket
                ? 'text-4xl sm:text-5xl'
                : 'text-[30px] sm:text-[34px]'
            } font-bold text-[#17221D] tracking-tight leading-none tabular-nums`}
          >
            {ticketDisplay}
          </span>

          {/* Bàn / Mang đi: Chữ semibold đơn giản, không huy hiệu, không icon */}
          {isDineIn ? (
            <span className="text-sm font-semibold text-[#17221D]">
              {order.tableLabel || 'Bàn phục vụ'}
            </span>
          ) : (
            <span className="text-sm font-semibold text-[#55605C]">
              MANG ĐI
            </span>
          )}
        </div>

        {/* Giờ bắt đầu & Thời gian trôi qua: Chữ thuần túy, không badge, không icon */}
        <div className="flex items-center justify-between text-xs mt-1.5 font-medium gap-2">
          <span className="text-[#68746D] shrink-0">
            Bắt đầu {timeStr}
          </span>

          <div className="flex items-center gap-1 shrink-0 text-right">
            <span className="text-[#68746D]">Đã chờ:</span>
            <span className={`font-semibold tabular-nums ${elapsedColorClass}`}>
              {elapsedLabel}
            </span>
          </div>
        </div>

        {/* Ghi chú chung của đơn (nếu có): Chữ tinh tế, không hộp cam lớn, không icon */}
        {order.note && (
          <div
            className={`mt-2 text-xs leading-normal break-words ${
              isAllergyOrder ? 'text-[#C43D35] font-semibold' : 'text-[#8A4D00] font-medium'
            }`}
          >
            <span>Ghi chú: {order.note}</span>
          </div>
        )}
      </div>

      {/* 3. Danh sách các món ăn cần chế biến */}
      <div
        className={`pt-2.5 flex-1 min-h-0 overflow-y-auto divide-y divide-[#F0F2F1] kds-scrollbar ${
          isSingleTicket ? 'max-h-[60vh]' : 'max-h-[48vh] sm:max-h-[52vh]'
        }`}
      >
        {order.lines.map((line) => (
          <KitchenItemLine
            key={line.id}
            line={line}
            isSingleTicket={isSingleTicket}
          />
        ))}
      </div>
    </article>
  );
};
