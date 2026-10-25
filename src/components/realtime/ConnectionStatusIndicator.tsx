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
    containerClass: 'bg-[#F1F3F2] text-[#55605C] border-[#E9ECEA]',
    dotClass: 'bg-[#8A9490]',
    icon: Loader2,
    spin: true,
  },
  live: {
    label: 'Cập nhật trực tiếp',
    containerClass: 'bg-[#E8F4F0] text-[#165B4B] border-[#C6E7DC]',
    dotClass: 'bg-[#35977D]',
    icon: () => null,
    ping: true,
  },
  reconnecting: {
    label: 'Đang kết nối lại…',
    containerClass: 'bg-[#FEF6EE] text-[#B54708] border-[#F9DBAF]',
    dotClass: 'bg-[#F79009]',
    icon: Loader2,
    spin: true,
  },
  fallback: {
    label: 'Đang tự cập nhật định kỳ',
    containerClass: 'bg-[#F7F8F7] text-[#55605C] border-[#E9ECEA]',
    dotClass: 'bg-[#727B77]',
    icon: RefreshCw,
  },
  offline: {
    label: 'Mất kết nối mạng',
    containerClass: 'bg-[#FEF3F2] text-[#D92D20] border-[#FECDCA]',
    dotClass: 'bg-[#D92D20]',
    icon: WifiOff,
  },
  unauthorized: {
    label: 'Phiên truy cập không còn hiệu lực',
    containerClass: 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]',
    dotClass: 'bg-[#B42318]',
    icon: ShieldAlert,
  },
  error: {
    label: 'Chưa thể cập nhật',
    containerClass: 'bg-[#FEF6EE] text-[#8A4D00] border-[#F9DBAF]',
    dotClass: 'bg-[#F79009]',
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
