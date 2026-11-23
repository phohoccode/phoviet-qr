'use client';

import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface KitchenOfflineBannerProps {
  isStale?: boolean;
  isOffline?: boolean;
  lastSyncedAt?: string | null;
  onRetry?: () => void;
  className?: string;
}

export const KitchenOfflineBanner: React.FC<KitchenOfflineBannerProps> = ({
  isStale = false,
  isOffline = false,
  lastSyncedAt,
  onRetry,
  className = '',
}) => {
  if (!isStale && !isOffline) return null;

  const formattedTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  return (
    <aside
      role="alert"
      aria-live="assertive"
      data-testid="kds-offline-banner"
      className={`w-full bg-[#7F1D1D] text-[#FEE2E2] px-4 py-2.5 sm:px-6 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#EF4444] shadow-md ${className}`}
    >
      <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold min-w-0">
        <AlertTriangle className="w-5 h-5 text-[#FCA5A5] shrink-0" aria-hidden="true" />
        <span className="leading-snug">
          Mất kết nối — dữ liệu có thể chưa cập nhật.{' '}
          {formattedTime ? (
            <span className="font-normal opacity-90">
              Đang hiển thị bản chụp lúc {formattedTime}. Hệ thống đang tự động kết nối lại.
            </span>
          ) : (
            <span className="font-normal opacity-90">
              Đang thử kết nối lại với máy chủ...
            </span>
          )}
        </span>
      </div>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1.5 bg-[#991B1B] hover:bg-[#B91C1C] active:scale-95 text-white rounded-lg text-xs font-bold transition-all border border-[#FCA5A5]/40 shrink-0 flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          aria-label="Thử kết nối lại ngay"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Thử lại</span>
        </button>
      )}
    </aside>
  );
};
