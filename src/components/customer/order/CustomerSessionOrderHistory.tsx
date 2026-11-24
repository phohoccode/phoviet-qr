'use client';

import { ChevronDown, Clock3, Receipt, UtensilsCrossed, X } from 'lucide-react';
import type { CustomerSessionOrderHistory as SessionHistory } from '@contracts';
import { useScrollLock } from '@/hooks/use-scroll-lock';

const statusLabels: Record<SessionHistory['orders'][number]['status'], string> = {
  pending_payment: 'Chờ thanh toán',
  accepted: 'Chờ làm',
  preparing: 'Đang làm',
  ready: 'Sẵn sàng',
  completed: 'Đã giao',
  cancelled: 'Đã hủy',
  payment_exception: 'Cần đối soát thanh toán',
};
const statusClasses: Record<SessionHistory['orders'][number]['status'], string> = {
  pending_payment: 'border-[#FEDF89] bg-[#FFFAEB] text-[#B54708]',
  accepted: 'border-[#C6E7DC] bg-[#E8F4F0] text-[#1D725E]',
  preparing: 'border-[#F9DBAF] bg-[#FEF6EE] text-[#B54708]',
  ready: 'border-[#B2DDFF] bg-[#EFF8FF] text-[#175CD3]',
  completed: 'border-[#ABEFC6] bg-[#ECFDF3] text-[#027A48]',
  cancelled: 'border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]',
  payment_exception: 'border-[#FEDF89] bg-[#FFFAEB] text-[#B54708]',
};

export function CustomerSessionOrderHistory({
  history,
  isLoading = false,
  isStale = false,
  errorMessage = null,
  onRetry,
  isLoadingMore = false,
  onLoadMore,
  isOpen,
  onClose,
  tableLabel,
  onOpenBill,
}: {
  history: SessionHistory | null;
  isLoading?: boolean;
  isStale?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  isOpen?: boolean;
  onClose?: () => void;
  tableLabel?: string;
  onOpenBill?: () => void;
}) {
  const isSheetMode = isOpen !== undefined;
  // Khóa cuộn trang khi mở CustomerSessionOrderHistory dạng Drawer / Sheet
  useScrollLock(Boolean(isSheetMode && isOpen));

  if (isSheetMode && !isOpen) return null;

  const renderContent = () => {
    if (!history) {
      if (!isLoading && !errorMessage) return null;
      return (
        <div className="rounded-2xl border border-[#E9ECEA] bg-white p-3 text-xs text-[#727B77]">
          {isLoading ? 'Đang tải các lượt gọi món trong phiên…' : errorMessage}
          {!isLoading && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="ml-2 font-bold text-[#1D725E] underline"
            >
              Thử lại
            </button>
          )}
        </div>
      );
    }

    if (history.orders.length === 0) {
      return (
        <div className="rounded-2xl border border-[#E9ECEA] bg-white p-6 text-center text-xs text-[#727B77]">
          Chưa có lượt gọi món nào trong phiên hiện tại.
        </div>
      );
    }

    return (
      <div className="space-y-2">
        {(isStale || errorMessage) && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#F9DBAF] bg-[#FEF6EE] px-3 py-2 text-[11px] text-[#8A4D00]">
            <span>{errorMessage ?? 'Đang hiển thị danh sách đã tải trước đó.'}</span>
            {onRetry && (
              <button type="button" onClick={onRetry} className="shrink-0 font-bold underline">
                Thử lại
              </button>
            )}
          </div>
        )}
        {history.orders.map((order) => {
          const orderTime = order.acceptedAt ?? order.createdAt;
          return (
            <details
              key={order.id}
              className="group rounded-xl border border-[#E9ECEA] bg-[#FAFBFB] open:bg-white shadow-2xs"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-3 [&::-webkit-details-marker]:hidden">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-[#1D2522]">
                      {order.ticketNo
                        ? `Lượt #${String(order.ticketNo).padStart(3, '0')}`
                        : 'Lượt gọi món'}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusClasses[order.status]}`}
                    >
                      {statusLabels[order.status]}
                    </span>
                  </div>
                  <span className="mt-1 flex items-center gap-1 text-[11px] text-[#727B77]">
                    <Clock3 className="h-3 w-3" aria-hidden="true" />
                    {new Date(orderTime).toLocaleString('vi-VN', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    · {order.itemCount} phần
                  </span>
                </div>
                <ChevronDown
                  className="h-4 w-4 shrink-0 text-[#727B77] transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="border-t border-[#E9ECEA] px-3 pb-3 pt-2">
                <ul className="space-y-2">
                  {order.lines.map((line) => (
                    <li key={line.id} className="flex items-start gap-2 text-xs">
                      <span className="mt-0.5 flex h-5 min-w-5 items-center justify-center rounded bg-[#E8F4F0] px-1 font-bold text-[#1D725E]">
                        {line.quantity}×
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-[#1D2522]">
                          {line.name}
                          {line.variantName ? ` · ${line.variantName}` : ''}
                        </p>
                        {line.optionNames.length > 0 && (
                          <p className="mt-0.5 text-[11px] text-[#727B77]">
                            {line.optionNames.join(', ')}
                          </p>
                        )}
                        {line.note && (
                          <p className="mt-0.5 text-[11px] italic text-[#55605C]">
                            Ghi chú: {line.note}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
                {order.note && (
                  <p className="mt-2 border-l-2 border-[#F59E0B] bg-[#FFFAEB] px-2 py-1.5 text-[11px] text-[#8A4D00]">
                    Ghi chú đơn: {order.note}
                  </p>
                )}
              </div>
            </details>
          );
        })}
        {history.nextCursor && onLoadMore && (
          <button
            type="button"
            onClick={onLoadMore}
            disabled={isLoadingMore}
            className="w-full rounded-xl border border-[#C6E7DC] bg-[#E8F4F0] px-3 py-2 text-xs font-bold text-[#1D725E] disabled:opacity-60"
          >
            {isLoadingMore ? 'Đang tải thêm…' : 'Xem thêm lượt gọi món'}
          </button>
        )}
      </div>
    );
  };

  if (isSheetMode) {
    return (
      <div
        className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex sm:justify-end items-end sm:items-stretch animate-dialog-backdrop-in"
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-session-history-title"
        onClick={onClose}
      >
        <div
          className="w-full sm:max-w-md h-[90vh] sm:h-full bg-[#F5F6F5] rounded-t-3xl sm:rounded-none sm:rounded-l-3xl shadow-2xl border-t sm:border-t-0 sm:border-l border-[#E9ECEA] flex flex-col overflow-hidden pointer-events-auto animate-sheet-slide-up sm:animate-drawer-in"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header Drawer */}
          <div className="p-4 bg-white border-b border-[#E9ECEA] flex items-center justify-between shrink-0 z-10 gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-xs bg-[#E8F4F0] text-[#1D725E]">
                <UtensilsCrossed className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2
                    id="customer-session-history-title"
                    className="text-base font-bold text-[#1D2522] leading-tight"
                  >
                    Các lượt gọi món trong phiên
                  </h2>
                  {history?.sessionStatus === 'closed' && (
                    <span className="shrink-0 rounded-full border border-[#ABEFC6] bg-[#ECFDF3] px-2 py-0.5 text-[10px] font-bold text-[#027A48]">
                      Đã kết thúc
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#727B77] mt-0.5 truncate">
                  {tableLabel ? `${tableLabel} · ` : ''}
                  {history?.orders.length ?? 0} lượt gọi trong phiên
                </p>
              </div>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-[#F7F8F7] hover:bg-[#E9ECEA] flex items-center justify-center text-[#55605C] transition-colors shrink-0"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
            {renderContent()}

            {onOpenBill && (
              <div className="pt-2 pb-6">
                <button
                  type="button"
                  onClick={onOpenBill}
                  className="w-full h-11 rounded-xl bg-white border border-[#E9ECEA] hover:bg-[#F7F8F7] text-xs font-bold text-[#1D2522] flex items-center justify-center gap-2 shadow-xs transition-colors"
                >
                  <Receipt className="w-4 h-4 text-[#1D725E]" />
                  <span>Xem hóa đơn bàn</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Standalone inline section mode (for tests or embedded usage)
  if (!history) {
    if (!isLoading && !errorMessage) return null;
    return (
      <section className="px-4 pt-3" aria-live="polite">
        <div className="rounded-2xl border border-[#E9ECEA] bg-white p-3 text-xs text-[#727B77]">
          {isLoading ? 'Đang tải các lượt gọi món trong phiên…' : errorMessage}
          {!isLoading && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="ml-2 font-bold text-[#1D725E] underline"
            >
              Thử lại
            </button>
          )}
        </div>
      </section>
    );
  }
  if (history.orders.length === 0) return null;

  return (
    <section className="px-4 pt-3" aria-labelledby="customer-session-history-title">
      <div className="rounded-2xl border border-[#E9ECEA] bg-white p-3.5 shadow-xs">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F4F0] text-[#1D725E]">
              <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="customer-session-history-title" className="text-sm font-bold text-[#1D2522]">
                Các lượt gọi món trong phiên
              </h2>
              <p className="mt-0.5 text-[11px] text-[#727B77]">
                {history.orders.length} lượt gọi · cập nhật tự động
              </p>
            </div>
          </div>
          {history.sessionStatus === 'closed' && (
            <span className="shrink-0 rounded-full border border-[#ABEFC6] bg-[#ECFDF3] px-2 py-0.5 text-[10px] font-bold text-[#027A48]">
              Đã kết thúc
            </span>
          )}
        </div>

        <div className="mt-3">
          {renderContent()}
        </div>
      </div>
    </section>
  );
}
