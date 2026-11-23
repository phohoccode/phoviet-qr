'use client';

import React from 'react';
import { MapPin, ShoppingBag, Clock, AlertTriangle } from 'lucide-react';
import type { KitchenOrder } from './types';
import { formatTicketNo, formatClaimedTime } from './types';
import { KitchenItemLine } from './KitchenItemLine';

interface KitchenTicketCardProps {
  order: KitchenOrder;
  className?: string;
}

export const KitchenTicketCard: React.FC<KitchenTicketCardProps> = ({
  order,
  className = '',
}) => {
  const isDineIn = order.type === 'dine_in';
  const ticketDisplay = formatTicketNo(order.ticketNo);
  const { timeStr, elapsedMinutes, elapsedLabel } = formatClaimedTime(order.claimedAt);

  // Cảnh báo nếu đơn đã nhận trên 15 phút mà chưa làm xong
  const isUrgent = elapsedMinutes >= 15;

  return (
    <article
      data-testid={`kds-ticket-${order.id}`}
      className={`bg-white border-2 ${
        isUrgent ? 'border-[#EF4444]' : 'border-[#E2E8F0]'
      } rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-md transition-all duration-200 animate-kds-ticket-in relative overflow-hidden ${className}`}
    >
      {/* Cảnh báo viền đỏ nhẹ nếu chờ lâu */}
      {isUrgent && (
        <div className="absolute top-0 right-0 left-0 bg-[#EF4444] text-white text-[11px] font-black uppercase text-center py-0.5 tracking-wider">
          Đơn chờ lâu ({elapsedLabel})
        </div>
      )}

      {/* 1. Header của Ticket: Số phiếu lớn + Bàn/Mang đi + Thời gian nhận */}
      <div className={`border-b border-[#E9ECEA] pb-3 mb-3 ${isUrgent ? 'pt-3' : ''}`}>
        <div className="flex items-center justify-between gap-3">
          {/* Số phiếu to rõ đọc từ 2-4m */}
          <div className="flex items-baseline gap-2">
            <span className="text-3xl sm:text-4xl lg:text-5xl font-black text-[#1D2522] tracking-tight leading-none">
              {ticketDisplay}
            </span>
          </div>

          {/* Huy hiệu Bàn hoặc Mang đi */}
          <div className="shrink-0">
            {isDineIn ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black text-xs sm:text-sm bg-[#E8F4F0] text-[#1D725E] border border-[#A7D7C7] shadow-xs">
                <MapPin className="w-4 h-4 text-[#1D725E]" aria-hidden="true" />
                <span>{order.tableLabel || 'Tại bàn'}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black text-xs sm:text-sm bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D] shadow-xs">
                <ShoppingBag className="w-4 h-4 text-[#B45309]" aria-hidden="true" />
                <span>MANG ĐI</span>
              </span>
            )}
          </div>
        </div>

        {/* Thời gian nhận & Thời gian trôi qua */}
        <div className="flex items-center justify-between text-xs sm:text-sm text-[#727B77] mt-2.5 font-medium">
          <span className="flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#1D725E]" aria-hidden="true" />
            <span>Bắt đầu lúc: <strong className="text-[#1D2522]">{timeStr}</strong></span>
          </span>

          <span className={`font-bold ${isUrgent ? 'text-[#DC2626]' : 'text-[#1D725E]'}`}>
            {elapsedLabel}
          </span>
        </div>
      </div>

      {/* 2. Ghi chú chung của đơn (nếu khách/nhân viên ghi) */}
      {order.note && (
        <div className="mb-3 p-3 bg-[#FEF3C7]/60 border-l-4 border-[#F59E0B] rounded-r-xl text-xs sm:text-sm text-[#92400E] font-semibold flex items-start gap-2 shadow-xs border border-[#FDE68A]">
          <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="leading-snug">
            <span className="font-extrabold uppercase text-[#78350F]">Ghi chú đơn: </span>
            <span>{order.note}</span>
          </div>
        </div>
      )}

      {/* 3. Danh sách các món ăn cần chế biến (Cuộn mượt mà nếu danh sách dài) */}
      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F1F3F2] pr-1.5 kds-scrollbar max-h-[50vh] sm:max-h-[55vh]">
        {order.lines.map((line) => (
          <KitchenItemLine key={line.id} line={line} />
        ))}
      </div>

      {/* 4. Footer phiếu chế biến: Thông tin dịch vụ & Không có nút thao tác */}
      <div className="border-t border-[#E9ECEA] pt-2.5 mt-3 flex items-center justify-between text-[11px] sm:text-xs text-[#727B77]">
        <span>Ngày: {order.serviceDate}</span>
        <span className="text-[#1D2522] font-semibold">
          {order.lines.reduce((acc, cur) => acc + cur.quantity, 0)} phần món
        </span>
      </div>
    </article>
  );
};
