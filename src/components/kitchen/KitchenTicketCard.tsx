'use client';

import React, { useState, useEffect } from 'react';
import { Clock, AlertCircle, Info } from 'lucide-react';
import type { KitchenOrder } from './types';
import {
  formatTicketNo,
  formatDuration,
  getKitchenSlaStyle,
  isAllergyNote,
} from './types';
import { KitchenItemLine } from './KitchenItemLine';

export interface KitchenTicketCardProps {
  order: KitchenOrder;
  isSingleTicket?: boolean;
  isNew?: boolean;
  simulatedElapsedSec?: number;
  simulatedOffsetSec?: number;
  className?: string;
}

/**
 * KitchenTicketCard — Phiếu hiển thị đơn hàng chế biến tại Bếp (KDS Redesign).
 * Tối ưu hóa theo chuẩn SaaS/POS KDS:
 * - Viền đỉnh 3px báo trạng thái SLA (Xanh ngọc <5m, Vàng 5-10m, Đỏ >=10m, Xanh dương xung nhịp cho đơn mới).
 * - Số bàn to rõ nét (`text-lg sm:text-xl font-bold`), mã đơn `#010`, timer pill hiển thị mm:ss.
 * - Dải phân cách metadata: Giờ vào đơn và tổng số phần món.
 * - Danh sách món phân chia rõ ràng.
 */
export const KitchenTicketCard: React.FC<KitchenTicketCardProps> = ({
  order,
  isSingleTicket = false,
  isNew = false,
  simulatedElapsedSec,
  simulatedOffsetSec = 0,
  className = '',
}) => {
  const isDineIn = order.type === 'dine_in';
  const ticketDisplay = formatTicketNo(order.ticketNo);

  // Lưu timestamp hiện tại trong state để tuân thủ quy tắc React Purity (không gọi Date.now trực tiếp trong render)
  const [now, setNow] = useState<number>(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Tính thời gian chờ (giây)
  const currentNow =
    now > 0
      ? now
      : order.claimedAt
        ? new Date(order.claimedAt).getTime()
        : 0;
  const baseSeconds = order.claimedAt
    ? Math.max(
        0,
        Math.floor((currentNow - new Date(order.claimedAt).getTime()) / 1000)
      )
    : 0;
  const waitSeconds =
    simulatedElapsedSec !== undefined
      ? simulatedElapsedSec
      : baseSeconds + simulatedOffsetSec;

  const style = getKitchenSlaStyle(waitSeconds, isNew);
  const totalPortions = order.lines.reduce(
    (sum, line) => sum + line.quantity,
    0
  );

  const startTimeStr = order.claimedAt
    ? (() => {
        try {
          return new Date(order.claimedAt).toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
          });
        } catch {
          return 'Vừa nhận';
        }
      })()
    : 'Vừa nhận';

  const isAllergyOrder = isAllergyNote(order.note);
  const tableTitle =
    order.tableLabel || (isDineIn ? 'Bàn phục vụ' : 'MANG ĐI');

  return (
    <article
      data-testid={`kds-ticket-${order.id}`}
      className={`rounded-xl overflow-hidden transition-all duration-200 animate-ticket-enter select-none ${
        style.cardClass
      } ${isSingleTicket ? 'w-full' : ''} ${className}`}
    >
      {/* 1. Thanh chỉ báo SLA 3px tinh tế trên đỉnh thẻ */}
      <div className={`h-[3px] w-full shrink-0 ${style.topBarClass}`} aria-hidden="true" />

      {/* 2. Header thẻ: Tên bàn nổi bật + Mã đơn + Timer Pill */}
      <div className="px-4 pt-3 pb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2 min-w-0">
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 truncate">
            {tableTitle}
          </h2>
          <span className="font-mono text-xs font-medium text-slate-400 shrink-0">
            {ticketDisplay}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {style.isNew && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-sky-500 text-white rounded">
              Mới
            </span>
          )}
          <div
            data-timer-id={order.id}
            className={`inline-flex items-center gap-1 font-mono tabular-nums text-xs font-semibold px-2 py-1 rounded-md ${style.timerBadgeClass}`}
          >
            <Clock className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
            <span>{formatDuration(waitSeconds)}</span>
          </div>
        </div>
      </div>

      {/* 3. Dải metadata phụ: Thời gian bắt đầu & Tổng số phần món */}
      <div className="px-4 py-1.5 bg-slate-50/80 border-y border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <span>Vào lúc {startTimeStr}</span>
        <span className="font-medium">{totalPortions} phần</span>
      </div>

      {/* Ghi chú chung của đơn (nếu có) */}
      {order.note && (
        <div className="px-4 pt-2.5">
          <div
            className={`p-2 rounded-md border-l-2 text-xs flex items-start gap-1.5 leading-relaxed ${
              isAllergyOrder
                ? 'bg-red-50/90 border-red-500 text-[#C43D35] font-semibold'
                : 'bg-amber-50/90 border-amber-500 text-[#8A4D00] font-medium'
            }`}
          >
            {isAllergyOrder ? (
              <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <Info className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>Ghi chú: {order.note}</span>
          </div>
        </div>
      )}

      {/* 4. Danh sách các món ăn cần chế biến */}
      <div
        className={`p-4 divide-y divide-slate-100 overflow-y-auto no-scrollbar ${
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
