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
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-500/20 select-none ${className}`}
        title="Đang nhận cập nhật thời gian thực"
        data-testid="kds-connection-live"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        <span>Trực tuyến</span>
      </span>
    );
  }

  if (mode === 'connecting' || mode === 'reconnecting') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200/80 dark:border-amber-500/20 select-none ${className}`}
        title="Đang kết nối lại với hệ thống"
        data-testid="kds-connection-connecting"
      >
        <RefreshCw className="w-3 h-3 animate-spin text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
        <span>Đang kết nối...</span>
      </span>
    );
  }

  if (mode === 'fallback') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-full bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-400 border border-sky-200/80 dark:border-sky-500/20 select-none ${className}`}
        title="Chế độ tự động làm mới định kỳ"
        data-testid="kds-connection-fallback"
      >
        <RefreshCw className="w-3 h-3 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
        <span>Đang cập nhật</span>
      </span>
    );
  }

  if (mode === 'unauthorized') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-full bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 border border-red-200/80 dark:border-red-500/20 select-none ${className}`}
        title="Thiết bị chưa được xác thực"
        data-testid="kds-connection-unauthorized"
      >
        <ShieldAlert className="w-3 h-3 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
        <span>Chưa đăng nhập</span>
      </span>
    );
  }

  // offline hoặc error
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-full bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 border border-red-200/80 dark:border-red-500/20 select-none ${className}`}
      title="Mất kết nối mạng hoặc hệ thống đang gặp sự cố"
      data-testid="kds-connection-offline"
    >
      <WifiOff className="w-3 h-3 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
      <span>{isStale ? 'Dữ liệu cũ' : 'Mất kết nối'}</span>
    </span>
  );
};
