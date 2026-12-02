'use client';

import React, { useMemo } from 'react';
import { Clock, AlertCircle, StickyNote } from 'lucide-react';
import type { KitchenOrder } from './types';
import {
  formatTicketNo,
  getKitchenSlaStyle,
  isAllergyNote,
} from './types';
import { KitchenItemLine } from './KitchenItemLine';
import { useKitchenClock } from './use-kitchen-clock';
import type { KitchenLayoutMode } from '@/types/contracts/store-profile';

export interface KitchenTicketCardProps {
  order: KitchenOrder;
  isSingleTicket?: boolean;
  isNew?: boolean;
  layoutMode?: KitchenLayoutMode;
  simulatedElapsedSec?: number;
  simulatedOffsetSec?: number;
  className?: string;
}

function formatWaitMinutesLabel(totalSeconds: number): string {
  const safeSecs = Math.max(0, totalSeconds);
  const mins = Math.floor(safeSecs / 60);
  if (mins === 0) return 'Vừa vào (<1p)';
  return `${mins} phút`;
}

/**
 * KitchenTicketCard — Thẻ bàn Zero-Touch KDS:
 * Chỉ hiển thị 3 thông tin cốt lõi với cỡ chữ lớn, độ tương phản cao:
 * 1. SỐ BÀN (cỡ chữ lớn, in đậm)
 * 2. THỜI GIAN CHỜ (đếm phút real-time: 0-5p xanh, 5-10p vàng cam, >10p đỏ cảnh báo)
 * 3. DANH SÁCH MÓN + SỐ LƯỢNG + GHI CHÚ KHÁCH NỔI BẬT
 */
const KitchenTicketCardComponent: React.FC<KitchenTicketCardProps> = ({
  order,
  isSingleTicket = false,
  isNew = false,
  layoutMode = 'board_compact',
  simulatedElapsedSec,
  simulatedOffsetSec = 0,
  className = '',
}) => {
  const isDineIn = order.type === 'dine_in';
  const ticketDisplay = formatTicketNo(order.ticketNo);

  const claimedAtMs = useMemo(() => {
    if (!order.claimedAt) return 0;
    const ms = new Date(order.claimedAt).getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }, [order.claimedAt]);

  const now = useKitchenClock(
    simulatedElapsedSec === undefined && claimedAtMs > 0,
  );

  const currentNow = now > 0 ? now : claimedAtMs;
  const baseSeconds =
    claimedAtMs > 0
      ? Math.max(0, Math.floor((currentNow - claimedAtMs) / 1000))
      : 0;
  const waitSeconds =
    simulatedElapsedSec !== undefined
      ? simulatedElapsedSec
      : baseSeconds + simulatedOffsetSec;

  const waitMinutesBucket = Math.floor(waitSeconds / 60);
  const style = useMemo(
    () => getKitchenSlaStyle(waitMinutesBucket * 60, isNew),
    [waitMinutesBucket, isNew],
  );

  const isAllergyOrder = useMemo(() => isAllergyNote(order.note), [order.note]);
  const tableTitle =
    order.tableLabel || (isDineIn ? 'Bàn phục vụ' : 'MANG ĐI');

  return (
    <article
      data-testid={`kds-ticket-${order.id}`}
      className={`w-full min-w-0 rounded-2xl overflow-hidden transition-all duration-200 animate-ticket-enter select-none ${
        style.cardClass
      } ${isSingleTicket ? 'w-full' : ''} ${className}`}
    >
      {/* 1. Thanh màu SLA nổi bật trên đỉnh thẻ (0-5p Xanh, 5-10p Vàng cam, >10p Đỏ) */}
      <div className={`h-1.5 w-full shrink-0 ${style.topBarClass}`} aria-hidden="true" />

      {/* 2. Header thẻ: SỐ BÀN cực lớn in đậm + THỜI GIAN CHỜ đếm phút real-time */}
      <div className="px-3.5 py-2.5 sm:px-4 sm:py-3.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/40 min-w-0">
        <div className="flex items-baseline gap-2 min-w-0 flex-1">
          <h2 className="text-xl sm:text-3xl font-extrabold tracking-tight text-slate-900 truncate">
            {tableTitle}
          </h2>
          <span className="font-mono text-xs sm:text-sm font-bold text-slate-400 shrink-0">
            {ticketDisplay}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div
            data-timer-id={order.id}
            className={`inline-flex items-center gap-1 sm:gap-1.5 font-mono tabular-nums text-xs sm:text-base font-extrabold px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl whitespace-nowrap ${style.timerBadgeClass}`}
          >
            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
            <span>{formatWaitMinutesLabel(waitSeconds)}</span>
          </div>
        </div>
      </div>

      {/* Ghi chú chung của cả bàn (nếu có) */}
      {order.note && (
        <div className="px-3.5 sm:px-4 pt-3 min-w-0">
          <div
            className={`px-3 py-2 rounded-lg border-l-4 text-xs sm:text-base font-extrabold flex items-start gap-2 leading-snug min-w-0 ${
              isAllergyOrder
                ? 'bg-red-100/95 border-red-600 text-[#C43D35]'
                : 'bg-amber-100/95 border-amber-500 text-[#8A4D00]'
            }`}
          >
            {isAllergyOrder ? (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <StickyNote className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span className="min-w-0 break-words">Ghi chú: {order.note}</span>
          </div>
        </div>
      )}

      {/* 3. Danh sách món ăn + số lượng + ghi chú từng món */}
      <div
        data-layout-mode={layoutMode}
        className="p-3.5 sm:p-4 divide-y divide-slate-100 min-w-0"
      >
        {order.lines.map((line) => (
          <KitchenItemLine
            key={line.id}
            line={line}
            isSingleTicket={isSingleTicket}
            emphasizeModifiers={layoutMode === 'ticket_detail'}
          />
        ))}
      </div>
    </article>
  );
};

export const KitchenTicketCard = React.memo(KitchenTicketCardComponent);
