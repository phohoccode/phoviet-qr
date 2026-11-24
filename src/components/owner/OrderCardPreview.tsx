'use client';

import React from 'react';
import { Clock, ShoppingBag, MapPin } from 'lucide-react';
import type { OrderDetail } from '../../../docs/contracts/types';
import { OwnerStatusBadge } from './OwnerStatusBadge';

interface OrderCardPreviewProps {
  order: OrderDetail;
  isSelected: boolean;
  onSelect: () => void;
  className?: string;
}

/**
 * OrderCardPreview — Thẻ đơn hàng đơn lẻ trong hàng đợi của chủ quán.
 * Hiển thị số Ticket lớn (FIFO), loại đơn, số lượng món, trạng thái và thời gian chờ.
 */
export const OrderCardPreview: React.FC<OrderCardPreviewProps> = ({
  order,
  isSelected,
  onSelect,
  className = '',
}) => {
  const formattedTotal = new Intl.NumberFormat('vi-VN').format(order.totalVnd) + ' đ';
  const isDineIn = order.type === 'dine_in';

  return (
    <article
      onClick={onSelect}
      className={`p-4 rounded-2xl border transition-all duration-150 cursor-pointer select-none ${
        isSelected
          ? 'bg-[#E8F5F0]/50 border-[#1B6B56] shadow-none ring-1 ring-[#1B6B56]'
          : 'bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/60 shadow-none'
      } ${className}`}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      aria-label={`Đơn hàng ticket ${order.ticketNo || 'chưa cấp'}, loại ${
        isDineIn ? order.table?.label || 'Tại bàn' : 'Mang đi'
      }, trạng thái ${order.statusLabel}`}
      aria-pressed={isSelected}
    >
      {/* Hàng 1: Số Ticket & Trạng thái */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-base font-bold text-slate-900 tabular-nums">
            {order.ticketNo ? `#${String(order.ticketNo).padStart(3, '0')}` : 'Chưa có ticket'}
          </span>

          {/* Huy hiệu loại đơn — Nhãn phụ xám nhẹ không viền */}
          {isDineIn ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 text-slate-600 border-0">
              <MapPin className="w-3 h-3 text-slate-400" />
              <span>{order.table?.label || 'Tại bàn'}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 text-slate-600 border-0">
              <ShoppingBag className="w-3 h-3 text-slate-400" />
              <span>Mang đi</span>
            </span>
          )}
        </div>

        {/* Trạng thái đơn */}
        <OwnerStatusBadge status={order.status} />
      </div>

      {/* Hàng 2: Tóm tắt món ăn */}
      <div className="mt-2 text-xs text-slate-500 line-clamp-1">
        {order.lines && order.lines.length > 0
          ? order.lines.map((l) => `${l.quantity}x ${l.name}`).join(', ')
          : `${order.itemCount} món ăn`}
      </div>

      {/* Hàng 3: Thời gian chờ & Tổng tiền */}
      <div className="mt-3 pt-2.5 border-t border-slate-200/80 flex items-center justify-between text-xs">
        <div className="flex items-center gap-1 text-slate-500">
          <Clock className="w-3.5 h-3.5" />
          <span>Vừa nhận</span>
        </div>
        <span className="font-extrabold text-[#1B6B56]">{formattedTotal}</span>
      </div>
    </article>
  );
};
