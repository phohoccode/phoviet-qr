'use client';

import React, { useEffect } from 'react';
import { useKitchenSnapshot } from '@/features/kitchen/use-kitchen-snapshot';
import type { KitchenSnapshot } from '@/features/kitchen/schemas';
import type { ConnectionViewState } from '@/features/realtime/types';
import { KitchenHeader } from './KitchenHeader';
import { KitchenTicketCard } from './KitchenTicketCard';
import { KitchenEmptyState } from './KitchenEmptyState';
import { KitchenOfflineBanner } from './KitchenOfflineBanner';
import { KitchenDeviceLogin } from './KitchenDeviceLogin';

export interface KitchenDisplayViewProps {
  overrideSnapshot?: KitchenSnapshot | null;
  overrideConnection?: Partial<ConnectionViewState>;
  className?: string;
}

/**
 * KitchenDisplayView — Màn hình bếp TV Passive KDS B01 (Phở Việt).
 * - Hoàn toàn thụ động: không có nút Claim / Ready / Complete / Cancel.
 * - Kết nối trực tiếp read model Supabase Realtime qua useKitchenSnapshot().
 * - Hiển thị mọi đơn preparing của đúng store theo thứ tự nhận (FIFO tie-breakers).
 * - Tối ưu 16:9 TV 1080p, 1366x768, tablet landscape và mobile fallback.
 * - Tự động phục hồi sau mất mạng, cảnh báo stale snapshot trung thực.
 */
export const KitchenDisplayView: React.FC<KitchenDisplayViewProps> = ({
  overrideSnapshot,
  overrideConnection,
  className = '',
}) => {
  const liveConnection = useKitchenSnapshot();

  // Cho phép test hoặc preview nạp mock props
  const snapshot = overrideSnapshot !== undefined ? overrideSnapshot : liveConnection.snapshot;
  const state: ConnectionViewState = {
    ...liveConnection.state,
    ...overrideConnection,
  };

  const orders = snapshot?.orders ?? [];

  // Lắng nghe phím 'F' để bật nhanh toàn màn hình
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === 'f' || e.key === 'F') &&
        !['input', 'textarea'].includes((e.target as HTMLElement)?.tagName?.toLowerCase())
      ) {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Nếu chưa đăng nhập thiết bị và chưa có snapshot
  if (state.mode === 'unauthorized' && !snapshot) {
    return (
      <KitchenDeviceLogin
        onSuccess={async () => {
          await liveConnection.retry();
        }}
      />
    );
  }

  const isOfflineOrError = state.mode === 'offline' || state.mode === 'error';

  return (
    <div
      data-testid="kds-root-view"
      className={`min-h-screen w-full bg-white text-[#1D2522] flex flex-col antialiased selection:bg-[#35977D] selection:text-white ${className}`}
    >
      {/* 1. Header KDS: Logo, Trạng thái, Số đơn đang làm, Giờ thực tế, Fullscreen */}
      <KitchenHeader
        orderCount={orders.length}
        connectionMode={state.mode}
        isStale={state.isStale}
      />

      {/* 2. Cảnh báo mất kết nối nếu có sự cố mạng hoặc dữ liệu stale */}
      <KitchenOfflineBanner
        isStale={state.isStale}
        isOffline={isOfflineOrError}
        lastSyncedAt={state.lastSyncedAt}
        onRetry={() => void liveConnection.retry()}
      />

      {/* 3. Vùng hiển thị chính: Lưới đơn hàng hoặc Empty state */}
      <main className="flex-1 flex flex-col min-h-0 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-white kds-scrollbar">
        {orders.length === 0 ? (
          <div className="flex-1 flex items-center justify-center">
            <KitchenEmptyState />
          </div>
        ) : (
          <div
            data-testid="kds-tickets-grid"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4 sm:gap-6 auto-rows-max"
          >
            {orders.map((order) => (
              <KitchenTicketCard key={order.id} order={order} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
};
