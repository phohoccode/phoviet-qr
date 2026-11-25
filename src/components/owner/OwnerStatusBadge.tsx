'use client';

import React from 'react';
import {
  Clock,
  CheckCircle2,
  ChefHat,
  Bell,
  PackageCheck,
  XCircle,
  AlertTriangle,
  CreditCard,
  Check,
} from 'lucide-react';
import type { OrderStatus, PaymentStatus } from '../../../docs/contracts/types';

interface OwnerStatusBadgeProps {
  status: OrderStatus | PaymentStatus;
  className?: string;
}

/**
 * OwnerStatusBadge — Huy hiệu trạng thái dành cho Dashboard chủ quán.
 * Tuân thủ nguyên tắc phân định màu sắc ngữ nghĩa tách biệt khỏi màu brand:
 * - Chờ làm: Xám trung tính
 * - Đang làm: Xanh dương Info
 * - Sẵn sàng: Xanh ngọc Success
 * - Chờ thanh toán / Ngoại lệ: Hổ phách Warning
 * - Đã giao: Xanh lá đậm
 * - Đã hủy: Đỏ Danger
 */
export const OwnerStatusBadge: React.FC<OwnerStatusBadgeProps> = ({
  status,
  className = '',
}) => {
  switch (status) {
    case 'pending_payment':
    case 'pending':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-500/10 text-amber-700 border-0 ${className}`}
        >
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          <span className='whitespace-nowrap'>Chờ thanh toán</span>
        </span>
      );

    case 'accepted':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-600 border-0 ${className}`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span className='whitespace-nowrap'>Chờ làm</span>
        </span>
      );

    case 'preparing':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-sky-500/10 text-sky-700 border-0 ${className}`}
        >
          <ChefHat className="w-3.5 h-3.5" aria-hidden="true" />
          <span className='whitespace-nowrap'>Đang làm</span>
        </span>
      );

    case 'ready':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-500/10 text-emerald-700 border-0 ${className}`}
        >
          <Bell className="w-3.5 h-3.5" aria-hidden="true" />
          <span className='whitespace-nowrap'>Sẵn sàng</span>
        </span>
      );

    case 'completed':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#35977D]/10 text-[#35977D] border-0 ${className}`}
        >
          <PackageCheck className="w-3.5 h-3.5" aria-hidden="true" />
          <span className='whitespace-nowrap'>Đã giao</span>
        </span>
      );

    case 'cancelled':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-rose-500/10 text-rose-600 border-0 ${className}`}
        >
          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
          <span className='whitespace-nowrap'>Đã hủy</span>
        </span>
      );

    case 'payment_exception':
    case 'exception':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-500/10 text-amber-700 border-0 ${className}`}
        >
          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
          <span className='whitespace-nowrap'>Cần đối soát</span>
        </span>
      );

    case 'paid':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#35977D]/10 text-[#35977D] border-0 ${className}`}
        >
          <Check className="w-3.5 h-3.5" aria-hidden="true" />
          <span className='whitespace-nowrap'>Đã trả tiền</span>
        </span>
      );

    case 'unpaid':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-600 border-0 ${className}`}
        >
          <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
          <span className='whitespace-nowrap'>Chưa thanh toán</span>
        </span>
      );

    default:
      return (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-600 border-0 ${className}`}
        >
          <span className='whitespace-nowrap'>{String(status)}</span>
        </span>
      );
  }
};
