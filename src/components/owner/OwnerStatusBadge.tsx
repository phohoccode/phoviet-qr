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
import { Badge, type BadgeVariant } from '@/components/ui';

interface OwnerStatusBadgeProps {
  status: OrderStatus | PaymentStatus;
  orderType?: 'dine_in' | 'takeaway';
  className?: string;
}

const STATUS_BADGE_MAP: Record<
  string,
  { variant: BadgeVariant; label: string; icon: React.ReactNode }
> = {
  pending_payment: {
    variant: 'warning',
    label: 'Chờ thanh toán',
    icon: <Clock className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  pending: {
    variant: 'warning',
    label: 'Chờ thanh toán',
    icon: <Clock className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  accepted: {
    variant: 'neutral',
    label: 'Chờ làm',
    icon: <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  preparing: {
    variant: 'info',
    label: 'Đang làm',
    icon: <ChefHat className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  ready: {
    variant: 'success',
    label: 'Sẵn sàng',
    icon: <Bell className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  completed: {
    variant: 'brand',
    label: 'Đã giao',
    icon: <PackageCheck className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  cancelled: {
    variant: 'error',
    label: 'Đã hủy',
    icon: <XCircle className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  payment_exception: {
    variant: 'warning',
    label: 'Cần đối soát',
    icon: <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  exception: {
    variant: 'warning',
    label: 'Cần đối soát',
    icon: <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  paid: {
    variant: 'brand',
    label: 'Đã trả tiền',
    icon: <Check className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  unpaid: {
    variant: 'neutral',
    label: 'Chưa thanh toán',
    icon: <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />,
  },
};

/**
 * OwnerStatusBadge — Huy hiệu trạng thái dùng chung Badge chuẩn Neo-Brutalism / Hard-Shadow nhẹ.
 */
export const OwnerStatusBadge: React.FC<OwnerStatusBadgeProps> = ({
  status,
  orderType,
  className = '',
}) => {
  const config = STATUS_BADGE_MAP[String(status)];
  if (!config) {
    return (
      <Badge variant="neutral" size="md" className={className}>
        {String(status)}
      </Badge>
    );
  }

  let label = config.label;
  if (status === 'completed' && orderType === 'dine_in') {
    label = 'Đã lên món';
  } else if (status === 'accepted' && orderType === 'takeaway') {
    label = 'Chờ xác nhận';
  }

  return (
    <Badge
      variant={config.variant}
      size="md"
      icon={config.icon}
      className={`gap-1.5 ${className}`}
    >
      {label}
    </Badge>
  );
};
