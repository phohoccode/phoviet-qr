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
 * Grid tự động điều chỉnh theo số lượng phiếu chế biến (Balanced Density Grid):
 * - 1 đơn: Hero ticket kích thước lớn ở giữa màn hình, dễ đọc từ khoảng cách xa.
 * - 2 đơn: Chia đều 2 cột lớn, tối ưu tầm nhìn.
 * - 3–4 đơn: Lưới 2 hoặc 4 cột tùy kích thước màn hình.
 * - 5–6 đơn: Lưới 3 hoặc 4 cột phân bổ cân bằng.
 * - 7+ đơn: Lưới đa cột phân bổ tối ưu (TV 4-5 cột, Desktop 3-4 cột), bảo toàn nghiêm ngặt thứ tự FIFO.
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
  return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-3.5 w-full items-start';
}

/**
 * KitchenDisplayView — Màn hình bếp TV Passive KDS (Phở Việt).
 * Phong cách: Modern Flat Kitchen (Balanced Density)
 * - Nền xám trung tính sáng #F5F6F5, bề mặt phiếu trắng phẳng #FFFFFF, viền mỏng tinh tế #E5EAE6.
 * - Phân cấp kiểu chữ (Typography) rõ ràng: Số phiếu, tên bàn, số lượng, tên món, ghi chú.
 * - Hoàn toàn thụ động (Passive Display): Không có nút Claim / Ready / Complete / Cancel.
 * - Bảo toàn tuyệt đối thứ tự FIFO (First-In, First-Out): Đơn nhận trước hiển thị trước.
 * - Độ chịu lỗi cao: Tự động giữ vững dữ liệu snapshot gần nhất khi mất kết nối.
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
  const totalPortions = orders.reduce(
    (acc, order) => acc + order.lines.reduce((lineAcc, line) => lineAcc + line.quantity, 0),
    0
  );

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
      className={`h-screen w-full bg-[#F5F6F5] text-[#17221D] flex flex-col antialiased selection:bg-[#35977D] selection:text-white overflow-hidden ${className}`}
    >
      {/* 1. Header KDS: Thanh công cụ tác nghiệp phẳng, gọn gàng, trực quan */}
      <KitchenHeader
        orderCount={orders.length}
        totalPortions={totalPortions}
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

      {/* 3. Vùng hiển thị chính: Lưới đơn hàng tự thích ứng mật độ cân bằng hoặc Empty state */}
      <main className="flex-1 flex flex-col min-h-0 overflow-y-auto p-3 sm:p-4 md:p-5 bg-[#F5F6F5] kds-scrollbar">
        {orders.length === 0 ? (
          <div className="flex-1 flex items-center justify-center">
            <KitchenEmptyState />
          </div>
        ) : (
          <div className="w-full flex-1 flex flex-col justify-start">
            {orders.length >= 5 && (
              <div className="w-full flex items-center justify-between text-xs font-semibold text-[#68746D] pb-2 px-1 select-none">
                <span>Hiển thị {orders.length} phiếu chế biến</span>
                <span className="hidden sm:inline">Thứ tự làm từ trái sang phải</span>
              </div>
            )}
            <div
              data-testid="kds-tickets-grid"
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

      {/* 4. Footer thanh mảnh: Nhãn nhận diện hệ thống và trạng thái đồng bộ thời gian thực */}
      <footer className="h-7 sm:h-8 bg-white border-t border-[#E5EAE6] px-4 flex items-center justify-between text-[11px] sm:text-xs text-[#68746D] shrink-0 select-none">
        <div className="flex items-center gap-2">
          <span className="font-bold text-[#1D725E]">Phở Việt POS</span>
          <span className="text-[#A0A8A5] hidden sm:inline">·</span>
          <span className="hidden sm:inline">Màn hình chế biến KDS</span>
        </div>
        <div className="flex items-center gap-1.5 font-medium text-[11px] text-[#68746D]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#1D725E]" />
          <span>Tự động cập nhật thời gian thực</span>
        </div>
      </footer>
    </div>
  );
};
