'use client';

import { ChevronDown, Clock3, Receipt, UtensilsCrossed, X } from 'lucide-react';
import type { CustomerSessionOrderHistory as SessionHistory } from '@contracts';
import { useScrollLock } from '@/hooks/use-scroll-lock';
import { useAnimatedDialogClose } from '@/hooks/use-animated-dialog-close';
import { Badge, Drawer, type BadgeVariant } from '@/components/ui';

const statusLabels: Record<SessionHistory['orders'][number]['status'], string> = {
  pending_payment: 'Chờ thanh toán',
  accepted: 'Chờ làm',
  preparing: 'Đang làm',
  ready: 'Sẵn sàng',
  completed: 'Đã giao',
  cancelled: 'Đã hủy',
  payment_exception: 'Cần kiểm tra thanh toán',
};
const statusVariants: Record<SessionHistory['orders'][number]['status'], BadgeVariant> = {
  pending_payment: 'warning',
  accepted: 'brand',
  preparing: 'warning',
  ready: 'info',
  completed: 'success',
  cancelled: 'error',
  payment_exception: 'warning',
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

  const { isClosing, handleAnimatedClose } = useAnimatedDialogClose(() => {
    onClose?.();
  });

  if (isSheetMode && !isOpen) return null;

  const renderContent = (flatSheet = false) => {
    if (!history) {
      if (!isLoading && !errorMessage) return null;
      if (isLoading) {
        return (
          <div
            role="status"
            aria-busy="true"
            aria-label="Đang tải các lượt gọi món…"
            className={
              flatSheet
                ? "divide-y divide-[#E9ECEA] animate-pulse motion-reduce:animate-none"
                : "rounded-2xl border border-[#E9ECEA] bg-white divide-y divide-[#E9ECEA] animate-pulse motion-reduce:animate-none"
            }
          >
            <span className="sr-only">Đang tải các lượt gọi món…</span>
            {(flatSheet ? [0, 1, 2] : [0, 1]).map((idx) => (
              <div
                key={idx}
                className={`flex items-center justify-between gap-2 ${
                  flatSheet ? "px-4 py-3.5" : "p-3"
                }`}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <div className="h-3.5 w-20 bg-[#E9ECEA] rounded" />
                    <div
                      className={`h-4 w-20 rounded-full ${
                        idx === 0 ? "bg-[#E8F4F0]/80" : "bg-[#F7F8F7]"
                      }`}
                    />
                  </div>
                  <div className="h-3 w-36 bg-[#F7F8F7] rounded" />
                </div>
                <div className="h-4 w-4 rounded bg-[#F7F8F7] shrink-0" />
              </div>
            ))}
          </div>
        );
      }

      return (
        <div
          className={
            flatSheet
              ? "px-4 py-6 text-xs text-[#55605C]"
              : "rounded-2xl border border-[#E9ECEA] bg-white p-3 text-xs text-[#727B77]"
          }
        >
          {errorMessage}
          {onRetry && (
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
        <div
          className={
            flatSheet
              ? "px-4 py-10 text-center text-xs text-[#55605C]"
              : "rounded-2xl border border-[#E9ECEA] bg-white p-6 text-center text-xs text-[#727B77]"
          }
        >
          Chưa có lượt gọi món nào.
        </div>
      );
    }

    return (
      <div className={flatSheet ? "divide-y divide-[#E9ECEA]" : "space-y-2"}>
        {(isStale || errorMessage) && (
          <div className={flatSheet ? "px-4 py-2.5 bg-[#FEF6EE] flex items-center justify-between gap-2 text-[11px] text-[#8A4D00]" : "flex items-center justify-between gap-2 rounded-xl border border-[#F9DBAF] bg-[#FEF6EE] px-3 py-2 text-[11px] text-[#8A4D00]"}>
            <span>{errorMessage ?? 'Đang hiển thị danh sách gần nhất.'}</span>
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
              className={
                flatSheet
                  ? "group bg-white"
                  : "group rounded-xl border border-[#E9ECEA] bg-[#FAFBFB] open:bg-white shadow-2xs"
              }
            >
              <summary
                className={`flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden ${
                  flatSheet ? "px-4 py-3.5 hover:bg-[#FAFBFB] transition-colors" : "p-3"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-[#1D2522]">
                      {order.ticketNo
                        ? `Lượt #${String(order.ticketNo).padStart(3, '0')}`
                        : 'Lượt gọi món'}
                    </span>
                    <Badge variant={statusVariants[order.status]} size="xs">
                      {statusLabels[order.status]}
                    </Badge>
                  </div>
                  <span className="mt-1 flex items-center gap-1 text-[11px] text-[#55605C]">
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
                  className="h-4 w-4 shrink-0 text-[#55605C] transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div
                className={
                  flatSheet
                    ? "bg-[#FAFBFB]/60 border-t border-[#E9ECEA]/70 px-4 pb-3.5 pt-2.5"
                    : "border-t border-[#E9ECEA] px-3 pb-3 pt-2"
                }
              >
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
                          <p className="mt-0.5 text-[11px] text-[#55605C]">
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
          <div className={flatSheet ? "px-4 py-3" : ""}>
            <button
              type="button"
              onClick={onLoadMore}
              disabled={isLoadingMore}
              className="w-full min-h-[44px] rounded-xl bg-[#E8F4F0] hover:bg-[#D5ECE4] px-3 py-2 text-xs font-bold text-[#1D725E] disabled:opacity-60 transition-colors"
            >
              {isLoadingMore ? 'Đang tải thêm…' : 'Xem thêm lượt gọi món'}
            </button>
          </div>
        )}
      </div>
    );
  };

  if (isSheetMode) {
    return (
      <Drawer
        isClosing={isClosing}
        onClose={handleAnimatedClose}
        maxWidthClass="sm:max-w-md"
        surfaceClass="bg-white"
        borderColorClass="border-[#E9ECEA]"
        aria-labelledby="customer-session-history-title"
      >
        {/* Header Drawer */}
          <div className="p-4 bg-white border-b border-[#E9ECEA] flex items-center justify-between shrink-0 z-10 gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 bg-[#E8F4F0] text-[#1D725E]">
                <UtensilsCrossed className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2
                    id="customer-session-history-title"
                    className="text-base font-bold text-[#1D2522] leading-tight"
                  >
                    Các lượt gọi món
                  </h2>
                  {history?.sessionStatus === 'closed' && (
                    <Badge variant="success" size="xs" className="shrink-0">
                      Đã kết thúc
                    </Badge>
                  )}
                </div>
                <p className="text-[11px] text-[#55605C] mt-0.5 truncate">
                  {tableLabel ? `${tableLabel} · ` : ''}
                  {history?.orders.length ?? 0} lượt gọi món
                </p>
              </div>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={handleAnimatedClose}
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl bg-[#F7F8F7] hover:bg-[#E9ECEA] flex items-center justify-center text-[#55605C] transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Body (Flat UI) */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white">
            {renderContent(true)}
          </div>

          {/* Sticky Footer */}
          {onOpenBill && (
            <div className="px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] bg-white border-t border-[#E9ECEA] shrink-0">
              <button
                type="button"
                onClick={onOpenBill}
                className="w-full h-11 rounded-xl bg-[#E8F4F0] hover:bg-[#D5ECE4] active:scale-[0.98] text-xs font-bold text-[#1D725E] flex items-center justify-center gap-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
              >
                <Receipt className="w-4 h-4 text-[#1D725E]" aria-hidden="true" />
                <span>Xem hóa đơn bàn</span>
              </button>
            </div>
          )}
      </Drawer>
    );
  }

  // Standalone inline section mode (for tests or embedded usage)
  if (!history) {
    if (!isLoading && !errorMessage) return null;
    return (
      <section className="px-4 pt-3" aria-live="polite">
        <div className="rounded-2xl border border-[#E9ECEA] bg-white p-3 text-xs text-[#727B77]">
          {isLoading ? 'Đang tải các lượt gọi món…' : errorMessage}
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
                Các lượt gọi món
              </h2>
              <p className="mt-0.5 text-[11px] text-[#727B77]">
                {history.orders.length} lượt gọi món
              </p>
            </div>
          </div>
          {history.sessionStatus === 'closed' && (
            <Badge variant="success" size="xs" className="shrink-0">
              Đã kết thúc
            </Badge>
          )}
        </div>

        <div className="mt-3">
          {renderContent()}
        </div>
      </div>
    </section>
  );
}
