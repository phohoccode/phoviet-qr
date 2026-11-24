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
      className={`w-full bg-[#FEF3F2] text-[#912018] px-4 py-2 sm:px-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#FECDCA] select-none ${className}`}
    >
      <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold min-w-0">
        <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 text-[#C43D35] shrink-0" aria-hidden="true" />
        <span className="leading-snug">
          Mất kết nối — dữ liệu có thể chưa cập nhật.{' '}
          {formattedTime ? (
            <span className="font-normal text-[#912018]/90">
              Đang hiển thị bản chụp lúc {formattedTime}. Hệ thống đang tự động kết nối lại.
            </span>
          ) : (
            <span className="font-normal text-[#912018]/90">
              Đang thử kết nối lại với hệ thống...
            </span>
          )}
        </span>
      </div>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1 bg-[#C43D35] hover:bg-[#912018] active:bg-[#7A1913] text-white rounded-lg text-xs font-bold transition-colors shrink-0 flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C43D35] cursor-pointer"
          aria-label="Thử kết nối lại ngay"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Thử lại</span>
        </button>
      )}
    </aside>
  );
};
