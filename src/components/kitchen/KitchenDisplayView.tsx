'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ListChecks,
  Plus,
  CheckCircle2,
  Clock,
  RotateCcw,
  ChevronDown,
  Volume2,
} from 'lucide-react';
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

const SAMPLE_SIMULATION_ORDERS = [
  {
    table: 'Bàn 05',
    items: [{ name: 'Cà phê muối', quantity: 2, variantName: null, toppings: [], note: 'Ít đá, đánh kem riêng' }],
  },
  {
    table: 'Bàn 03',
    items: [
      { name: 'Phở tái nạm', quantity: 2, variantName: 'Tô vừa', toppings: [], note: 'Không hành lá' },
      { name: 'Cà phê muối', quantity: 1, variantName: null, toppings: [], note: null },
    ],
  },
  {
    table: 'MANG ĐI',
    items: [{ name: 'Cà phê muối', quantity: 3, variantName: null, toppings: [], note: 'Đóng ly mang đi' }],
  },
  {
    table: 'Bàn 06',
    items: [
      { name: 'Phở đặc biệt', quantity: 1, variantName: 'Tô lớn', toppings: ['Quẩy giòn', 'Trứng chần'], note: 'Nước trong, thêm tiết' },
    ],
  },
];

/**
 * KitchenDisplayView — Màn hình bếp KDS Passive Display Redesign.
 * Tối giản, gọn gàng, đúng nghiệp vụ:
 * - Header 52px tinh gọn khớp 100% yêu cầu người dùng (không chứa nút âm thanh).
 * - Sub-Header "TỔNG HỢP CHẾ BIẾN" gom nhóm và đếm tổng số phần món đang chờ.
 * - Lưới phiếu chế biến SLA đa cấp (Xanh ngọc, Hổ phách, Đỏ, Xanh dương xung nhịp cho đơn mới).
 * - Tích hợp thanh công cụ mô phỏng nổi (Floating Dock) để kiểm thử luồng POS không gián đoạn.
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

  // State cục bộ cho sim bar, toast
  const [isSimBarOpen, setIsSimBarOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Simulation state
  const [simulatedOrders, setSimulatedOrders] = useState<KitchenOrder[] | null>(null);
  const [addedWaitSeconds, setAddedWaitSeconds] = useState<number>(0);
  const [newOrderIds, setNewOrderIds] = useState<Set<string>>(new Set());
  const nextSimIdRef = useRef<number>(16);

  // Orders danh sách hiện tại (được memoize an toàn cho React 19)
  const snapshotOrders = snapshot?.orders;
  const orders: KitchenOrder[] = useMemo(
    () => simulatedOrders ?? (snapshotOrders ?? []),
    [simulatedOrders, snapshotOrders]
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

  // Toast helper
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    const timer = setTimeout(() => {
      setToastMessage(null);
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  // Thao tác mô phỏng 1: Thêm đơn mới
  const handleSimulateNewOrder = () => {
    const template = SAMPLE_SIMULATION_ORDERS[Math.floor(Math.random() * SAMPLE_SIMULATION_ORDERS.length)];
    const simId = `sim-${String(nextSimIdRef.current++).padStart(3, '0')}`;
    const newOrder: KitchenOrder = {
      id: simId,
      ticketNo: nextSimIdRef.current - 1,
      serviceDate: new Date().toISOString().slice(0, 10),
      type: template.table === 'MANG ĐI' ? 'takeaway' : 'dine_in',
      tableLabel: template.table === 'MANG ĐI' ? null : template.table,
      claimedAt: new Date().toISOString(),
      status: 'preparing',
      note: null,
      lines: template.items.map((item, idx) => ({
        id: `${simId}-line-${idx + 1}`,
        name: item.name,
        quantity: item.quantity,
        variantName: item.variantName,
        toppings: item.toppings,
        note: item.note,
      })),
    };

    setSimulatedOrders((prev) => [...(prev ?? (snapshotOrders ?? [])), newOrder]);
    setNewOrderIds((prev) => new Set(prev).add(simId));

    // Sau 12s xóa trạng thái Mới
    setTimeout(() => {
      setNewOrderIds((prev) => {
        const next = new Set(prev);
        next.delete(simId);
        return next;
      });
    }, 12000);

    showToast(`Đã tiếp nhận đơn mới #${newOrder.ticketNo} — ${template.table}`);
  };

  // Thao tác mô phỏng 2: POS hoàn tất đơn cũ nhất
  const handleSimulatePosComplete = () => {
    if (orders.length === 0) {
      showToast('Không còn phiếu nào đang chờ');
      return;
    }
    const target = orders[0];
    setSimulatedOrders((prev) => (prev ?? (snapshotOrders ?? [])).slice(1));
    showToast(`POS đã trả xong phiếu #${target.ticketNo ?? target.id}`);
  };

  // Thao tác mô phỏng 3: Tăng thời gian chờ SLA (+2 phút)
  const handleSimulateFastForward = (minutes = 2) => {
    if (orders.length === 0) return;
    setAddedWaitSeconds((prev) => prev + minutes * 60);
    showToast(`Đã tăng thời gian chờ thêm ${minutes} phút`);
  };

  // Thao tác mô phỏng 4: Khôi phục dữ liệu ban đầu
  const handleResetDemo = () => {
    setSimulatedOrders(null);
    setAddedWaitSeconds(0);
    setNewOrderIds(new Set());
    nextSimIdRef.current = 16;
    showToast('Đã khôi phục dữ liệu ban đầu');
  };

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
      <main className="flex-1 min-h-0 overflow-y-auto p-4 lg:p-6 no-scrollbar pb-24">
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
                  isNew={newOrderIds.has(order.id)}
                  simulatedOffsetSec={addedWaitSeconds}
                />
              ))}
            </div>
          </div>
        )}
      </main>

      {/* TOAST THÔNG BÁO HỆ THỐNG */}
      {toastMessage && (
        <div
          id="toast-container"
          className="fixed top-16 right-5 z-50 flex flex-col gap-2 pointer-events-none animate-ticket-enter"
        >
          <div className="px-3.5 py-2 rounded-lg font-medium text-xs bg-slate-900 text-white border border-slate-800 shadow-lg">
            {toastMessage}
          </div>
        </div>
      )}

      {/* 4. THANH CÔNG CỤ MÔ PHỎNG TỐI GIẢN (FLOATING DOCK) */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[95vw]">
        {isSimBarOpen ? (
          <div
            id="sim-panel"
            className="bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-[0_8px_30px_rgb(0,0,0,0.08)] rounded-xl p-1.5 flex items-center gap-1.5 flex-wrap justify-center animate-ticket-enter"
          >
            <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 border-r border-slate-200 hidden sm:block">
              Mô phỏng
            </div>

            <button
              type="button"
              onClick={handleSimulateNewOrder}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs sm:text-[13px] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Thêm đơn mới</span>
            </button>

            <button
              type="button"
              onClick={handleSimulatePosComplete}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-medium text-xs sm:text-[13px] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              <span>Trả 1 đơn xong (POS)</span>
            </button>

            <button
              type="button"
              onClick={() => handleSimulateFastForward(2)}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-medium text-xs sm:text-[13px] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
              <span>+2 phút SLA</span>
            </button>

            <button
              type="button"
              onClick={() => {
                void soundManager.playNewOrder('kitchen');
                showToast('Đang phát thử chuông báo bếp (100% âm lượng)...');
              }}
              title="Kiểm tra âm thanh"
              aria-label="Kiểm tra âm thanh"
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-medium text-xs sm:text-[13px] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-slate-700" aria-hidden="true" />
              <span>Thử chuông</span>
            </button>

            <button
              type="button"
              onClick={handleResetDemo}
              title="Khôi phục dữ liệu mẫu"
              aria-label="Khôi phục dữ liệu mẫu"
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setIsSimBarOpen(false)}
              title="Thu gọn thanh mô phỏng"
              aria-label="Thu gọn thanh mô phỏng"
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            id="sim-restore-btn"
            onClick={() => setIsSimBarOpen(true)}
            className="mx-auto px-3.5 py-1.5 rounded-full bg-white/95 text-slate-700 text-xs font-medium border border-slate-200 shadow-md hover:bg-slate-50 cursor-pointer flex items-center gap-2 transition-all"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-slate-900" />
            <span>Thanh mô phỏng</span>
          </button>
        )}
      </div>
    </div>
  );
};
