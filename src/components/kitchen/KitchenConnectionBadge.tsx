'use client';

import React from 'react';
import { Wifi, WifiOff, RefreshCw, ShieldAlert } from 'lucide-react';
import type { ConnectionMode } from '@/features/realtime/types';

interface KitchenConnectionBadgeProps {
  mode: ConnectionMode;
  isStale?: boolean;
  className?: string;
}

export const KitchenConnectionBadge: React.FC<KitchenConnectionBadgeProps> = ({
  mode,
  isStale = false,
  className = '',
}) => {
  if (mode === 'live') {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#DCFCE7] text-[#15803D] border border-[#86EFAC] ${className}`}
        title="Đang nhận cập nhật trực tiếp theo thời gian thực (Realtime)"
        data-testid="kds-connection-live"
      >
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#22C55E] opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#16A34A]" />
        </span>
        <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Trực tuyến</span>
      </div>
    );
  }

  if (mode === 'connecting' || mode === 'reconnecting') {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D] ${className}`}
        title="Đang thiết lập kết nối đến máy chủ"
        data-testid="kds-connection-connecting"
      >
        <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
        <span>Đang kết nối...</span>
      </div>
    );
  }

  if (mode === 'fallback') {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#DBEAFE] text-[#1D4ED8] border border-[#93C5FD] ${className}`}
        title="Chế độ tự động làm mới định kỳ"
        data-testid="kds-connection-fallback"
      >
        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Tự đồng bộ (6s)</span>
      </div>
    );
  }

  if (mode === 'unauthorized') {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#FEE2E2] text-[#B91C1C] border border-[#FCA5A5] ${className}`}
        title="Thiết bị chưa được xác thực"
        data-testid="kds-connection-unauthorized"
      >
        <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Chưa đăng nhập</span>
      </div>
    );
  }

  // offline hoặc error
  return (
    <div
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#FEE2E2] text-[#B91C1C] border border-[#FCA5A5] ${className}`}
      title="Mất kết nối mạng hoặc lỗi máy chủ"
      data-testid="kds-connection-offline"
    >
      <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
      <span>{isStale ? 'Dữ liệu cũ' : 'Mất kết nối'}</span>
    </div>
  );
};
