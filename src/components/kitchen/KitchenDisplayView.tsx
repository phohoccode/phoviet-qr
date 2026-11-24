'use client';

import React, { useEffect, useRef, useMemo } from 'react';
import { ListChecks } from 'lucide-react';
import { useKitchenSnapshot } from '@/features/kitchen/use-kitchen-snapshot';
import type { KitchenSnapshot } from '@/features/kitchen/schemas';
import type { ConnectionViewState } from '@/features/realtime/types';
import { KitchenHeader } from './KitchenHeader';
import { KitchenTicketCard } from './KitchenTicketCard';
import { KitchenEmptyState } from './KitchenEmptyState';
import { KitchenOfflineBanner } from './KitchenOfflineBanner';
import { KitchenDeviceLogin } from './KitchenDeviceLogin';
import type { KitchenOrder } from './types';
import { soundManager } from '@/lib/audio/sound-manager';
import { soundDeduplicator } from '@/lib/audio/sound-deduplicator';

export interface KitchenDisplayViewProps {
  overrideSnapshot?: KitchenSnapshot | null;
  overrideConnection?: Partial<ConnectionViewState>;
  className?: string;
}

/**
 * Grid tự động điều chỉnh theo số lượng phiếu chế biến (Balanced Density Grid):
 */
function getAdaptiveGridClass(count: number): string {
  if (count === 1) {
    return 'max-w-4xl w-full mx-auto my-auto flex flex-col justify-center';
  }
  if (count === 2) {
    return 'grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-5 w-full items-start max-w-5xl mx-auto my-auto';
  }
  if (count <= 4) {
    return 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 lg:gap-4 w-full items-start';
  }
  if (count <= 6) {
    return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 w-full items-start';
  }
  return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3.5 sm:gap-4 w-full items-start';
}

/**
 * KitchenDisplayView — Màn hình bếp KDS Passive Display Redesign.
 * Tối giản, gọn gàng, đúng nghiệp vụ:
 * - Header 56–58px tinh gọn (Minimal Modern Flat UI).
 * - Sub-Header "TỔNG HỢP MÓN" gom nhóm và đếm tổng số phần món đang chờ.
 * - Lưới phiếu chế biến SLA đa cấp (Xanh ngọc, Hổ phách, Đỏ).
 */
export const KitchenDisplayView: React.FC<KitchenDisplayViewProps> = ({
  overrideSnapshot,
  overrideConnection,
  className = '',
}) => {
  const liveConnection = useKitchenSnapshot();

  // Snapshot và trạng thái kết nối
  const snapshot = overrideSnapshot !== undefined ? overrideSnapshot : liveConnection.snapshot;
  const state: ConnectionViewState = {
    ...liveConnection.state,
    ...overrideConnection,
  };

  // Orders danh sách hiện tại (lấy trực tiếp từ snapshot)
  const orders: KitchenOrder[] = useMemo(
    () => snapshot?.orders ?? [],
    [snapshot?.orders]
  );

  // Tổng hợp chế biến (All-Day Summary chips)
  const summaryChips = useMemo(() => {
    const map: Record<string, number> = {};
    orders.forEach((order) => {
      order.lines.forEach((line) => {
        map[line.name] = (map[line.name] || 0) + line.quantity;
      });
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [orders]);

  const totalPortions = useMemo(
    () => orders.reduce((acc, order) => acc + order.lines.reduce((lineAcc, line) => lineAcc + line.quantity, 0), 0),
    [orders]
  );

  // Baseline initialization & Event-driven Sound cho Kitchen Display
  const hasInitializedKitchenBaselineRef = useRef(false);

  useEffect(() => {
    if (!hasInitializedKitchenBaselineRef.current) {
      if (orders.length > 0) {
        soundDeduplicator.seedBaseline(orders.map((o) => `kitchen-new-order:${o.id}`));
      }
      hasInitializedKitchenBaselineRef.current = true;
      return;
    }

    // Khi có phiếu chế biến mới xuất hiện trên màn hình bếp
    for (const order of orders) {
      if (soundDeduplicator.checkAndMark(`kitchen-new-order:${order.id}`)) {
        void soundManager.playNewOrder('kitchen');
      }
    }
  }, [orders]);

  // Request Wake Lock để giữ màn hình TV luôn sáng
  useEffect(() => {
    if (typeof window !== 'undefined' && 'wakeLock' in navigator) {
      navigator.wakeLock.request('screen').catch(() => {});
    }
  }, []);

  // Điều khiển phím F (Fullscreen)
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
      className={`min-h-screen w-full bg-[#F5F6F5] text-slate-900 flex flex-col font-sans antialiased select-none overflow-hidden ${className}`}
    >
      {/* 1. TOP HEADER (56–58px, Minimal Modern Flat UI) */}
      <KitchenHeader
        orderCount={orders.length}
        totalPortions={totalPortions}
        connectionMode={state.mode}
        isStale={state.isStale}
      />

      {/* 2. HÀNG TỔNG HỢP MÓN (ALL-DAY SUMMARY) */}
      <section className="bg-white border-b border-slate-200 px-4 sm:px-6 py-2 min-h-[44px] flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 shrink-0">
          <ListChecks className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          <span>TỔNG HỢP MÓN</span>
        </div>

        <div id="summary-chips" className="flex flex-wrap items-center gap-2">
          {summaryChips.length === 0 ? (
            <span className="text-xs text-slate-400">Không có món chờ chế biến</span>
          ) : (
            summaryChips.map(([name, totalQty]) => (
              <div
                key={name}
                className="inline-flex items-center gap-1.5 bg-[#F8F9FA] border border-slate-200/80 pl-1.5 pr-2.5 py-0.5 rounded-lg shrink-0"
              >
                <span className="bg-slate-900 text-white font-mono tabular-nums font-bold text-xs px-1.5 py-0.5 rounded">
                  {totalQty}
                </span>
                <span className="text-xs sm:text-[13px] font-semibold text-slate-800 whitespace-nowrap">
                  {name}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Cảnh báo mất kết nối nếu có sự cố mạng */}
      <KitchenOfflineBanner
        isStale={state.isStale}
        isOffline={isOfflineOrError}
        lastSyncedAt={state.lastSyncedAt}
        onRetry={() => void liveConnection.retry()}
      />

      {/* 3. LƯỚI PHIẾU CHẾ BIẾN (PASSIVE DISPLAY — TUYỆT ĐỐI KHÔNG CÓ NÚT THAO TÁC TRÊN THẺ) */}
      <main className="flex-1 min-h-0 overflow-y-auto p-4 lg:p-6 no-scrollbar pb-8">
        {orders.length === 0 ? (
          <KitchenEmptyState />
        ) : (
          <div className="w-full flex-1 flex flex-col justify-start">
            {orders.length >= 5 && (
              <div className="w-full flex items-center justify-between text-xs font-semibold text-slate-500 pb-2.5 px-1 select-none">
                <span>
                  Hiển thị {orders.length} phiếu chế biến (Thứ tự tiếp nhận FIFO)
                </span>
                <span className="hidden sm:inline">Thứ tự ưu tiên từ trái sang phải</span>
              </div>
            )}
            <div
              data-testid="kds-tickets-grid"
              id="orders-grid"
              className={`w-full ${getAdaptiveGridClass(orders.length)}`}
            >
              {orders.map((order) => (
                <KitchenTicketCard
                  key={order.id}
                  order={order}
                  isSingleTicket={orders.length === 1}
                />
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
