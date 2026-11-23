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
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#E8F4F0] text-[#1D725E] border border-[#C6E7DC] select-none ${className}`}
        title="Đang nhận cập nhật trực tiếp theo thời gian thực (Realtime)"
        data-testid="kds-connection-live"
      >
        <Wifi className="w-3.5 h-3.5 text-[#1D725E] shrink-0" aria-hidden="true" />
        <span>Trực tuyến</span>
      </div>
    );
  }

  if (mode === 'connecting' || mode === 'reconnecting') {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#FEF6EE] text-[#8A4D00] border border-[#F9DBAF] select-none ${className}`}
        title="Đang thiết lập kết nối đến máy chủ"
        data-testid="kds-connection-connecting"
      >
        <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#8A4D00] shrink-0" aria-hidden="true" />
        <span>Đang kết nối...</span>
      </div>
    );
  }

  if (mode === 'fallback') {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#EBF3FB] text-[#1D528A] border border-[#CFE2F5] select-none ${className}`}
        title="Chế độ tự động làm mới định kỳ"
        data-testid="kds-connection-fallback"
      >
        <RefreshCw className="w-3.5 h-3.5 text-[#1D528A] shrink-0" aria-hidden="true" />
        <span>Tự đồng bộ (6s)</span>
      </div>
    );
  }

  if (mode === 'unauthorized') {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#FEF3F2] text-[#912018] border border-[#FECDCA] select-none ${className}`}
        title="Thiết bị chưa được xác thực"
        data-testid="kds-connection-unauthorized"
      >
        <ShieldAlert className="w-3.5 h-3.5 text-[#912018] shrink-0" aria-hidden="true" />
        <span>Chưa đăng nhập</span>
      </div>
    );
  }

  // offline hoặc error
  return (
    <div
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#FEF3F2] text-[#912018] border border-[#FECDCA] select-none ${className}`}
      title="Mất kết nối mạng hoặc lỗi máy chủ"
      data-testid="kds-connection-offline"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#912018] shrink-0" aria-hidden="true" />
      <span>{isStale ? 'Dữ liệu cũ' : 'Mất kết nối'}</span>
    </div>
  );
};
