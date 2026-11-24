'use client';

import React from 'react';
import { RefreshCw, ShieldAlert, WifiOff } from 'lucide-react';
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
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 select-none ${className}`}
        title="Đang nhận cập nhật thời gian thực"
        data-testid="kds-connection-live"
      >
        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
        <span>Trực tuyến</span>
      </span>
    );
  }

  if (mode === 'connecting' || mode === 'reconnecting') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 select-none ${className}`}
        title="Đang kết nối lại với hệ thống"
        data-testid="kds-connection-connecting"
      >
        <RefreshCw className="w-3 h-3 animate-spin text-amber-600 shrink-0" aria-hidden="true" />
        <span>Đang kết nối...</span>
      </span>
    );
  }

  if (mode === 'fallback') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 select-none ${className}`}
        title="Chế độ tự động làm mới định kỳ"
        data-testid="kds-connection-fallback"
      >
        <RefreshCw className="w-3 h-3 text-sky-600 shrink-0" aria-hidden="true" />
        <span>Đang cập nhật</span>
      </span>
    );
  }

  if (mode === 'unauthorized') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-red-700 select-none ${className}`}
        title="Thiết bị chưa được xác thực"
        data-testid="kds-connection-unauthorized"
      >
        <ShieldAlert className="w-3 h-3 text-red-600 shrink-0" aria-hidden="true" />
        <span>Chưa đăng nhập</span>
      </span>
    );
  }

  // offline hoặc error
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium text-red-700 select-none ${className}`}
      title="Mất kết nối mạng hoặc hệ thống đang gặp sự cố"
      data-testid="kds-connection-offline"
    >
      <WifiOff className="w-3 h-3 text-red-600 shrink-0" aria-hidden="true" />
      <span>{isStale ? 'Dữ liệu cũ' : 'Mất kết nối'}</span>
    </span>
  );
};
