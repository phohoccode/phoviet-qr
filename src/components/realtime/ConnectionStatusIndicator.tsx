'use client';

import React from 'react';
import {
  Loader2,
  RefreshCw,
  WifiOff,
  ShieldAlert,
  AlertTriangle,
} from 'lucide-react';
import {
  type ConnectionMode,
  type ConnectionStatusIndicatorProps,
  formatSyncedTime,
  formatSyncedFullTime,
} from './types';

export { formatSyncedTime, formatSyncedFullTime };

export const MODE_CONFIG: Record<
  ConnectionMode,
  {
    label: string;
    containerClass: string;
    dotClass: string;
    icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
    spin?: boolean;
    ping?: boolean;
  }
> = {
  connecting: {
    label: 'Đang kết nối…',
    containerClass: 'bg-slate-100 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
    icon: Loader2,
    spin: true,
  },
  live: {
    label: 'Cập nhật trực tiếp',
    containerClass: 'bg-[#E8F4F0] text-[#35977D] border-[#C6E7DC]',
    dotClass: 'bg-[#35977D]',
    icon: () => null,
    ping: true,
  },
  reconnecting: {
    label: 'Đang kết nối lại…',
    containerClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
    icon: Loader2,
    spin: true,
  },
  fallback: {
    label: 'Đang tự cập nhật định kỳ',
    containerClass: 'bg-slate-50 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
    icon: RefreshCw,
  },
  offline: {
    label: 'Mất kết nối mạng',
    containerClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-600',
    icon: WifiOff,
  },
  unauthorized: {
    label: 'Phiên truy cập không còn hiệu lực',
    containerClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-600',
    icon: ShieldAlert,
  },
  error: {
    label: 'Chưa thể cập nhật',
    containerClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
    icon: AlertTriangle,
  },
};

/**
 * ConnectionStatusIndicator — Trạng thái kết nối.
 * Do yêu cầu tối giản giao diện, không hiển thị trực tiếp lên UI để tránh làm vỡ bố cục header.
 */
export const ConnectionStatusIndicator: React.FC<ConnectionStatusIndicatorProps> = () => {
  return null;
};
