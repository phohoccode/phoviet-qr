"use client";

import React, { type RefObject } from "react";
import { Loader2, AlertCircle, RefreshCw, CheckCircle2 } from "lucide-react";

export interface OrdersPaginationFooterProps {
  /** Tham chiếu gắn thẻ sentinel cho IntersectionObserver */
  sentinelRef?: RefObject<HTMLDivElement | null>;
  /** Còn trang tiếp theo để tải hay không */
  hasMore: boolean;
  /** Đang tải thêm trang tiếp theo */
  isLoadingMore: boolean;
  /** Số lượng đơn hiện đã tải trên giao diện */
  loadedCount: number;
  /** Tổng số đơn chính xác từ server (nếu có) */
  totalCount: number | null;
  /** Nhãn nút tải thêm (FIFO vs Cũ hơn) */
  loadMoreLabel: string;
  /** Lỗi khi tải trang (nếu có) */
  errorMessage?: string | null;
  /** Callback kích hoạt tải thêm trang */
  onLoadMore: () => void | Promise<void>;
  /** Callback thử lại khi gặp lỗi */
  onRetry?: () => void | Promise<void>;
  /** ClassName bổ sung */
  className?: string;
}

/**
 * OrdersPaginationFooter — Thành phần điều khiển phân trang cuối danh sách (P02).
 * - Bao gồm sentinel ẩn cho IntersectionObserver tự động kích hoạt.
 * - Nút bấm thủ công "Tải thêm" làm fallback truy cập (accessibility & no-JS/no-observer).
 * - Thông báo kết thúc danh sách "Đã hiển thị toàn bộ X đơn hàng" khi hết dữ liệu.
 * - Hỗ trợ nút Thử lại khi gặp lỗi mạng, tuyệt đối không xóa trắng danh sách đã tải.
 */
export const OrdersPaginationFooter: React.FC<OrdersPaginationFooterProps> = ({
  sentinelRef,
  hasMore,
  isLoadingMore,
  loadedCount,
  totalCount,
  loadMoreLabel,
  errorMessage,
  onLoadMore,
  onRetry,
  className = "",
}) => {
  return (
    <div className={`space-y-2 pt-1 pb-3 ${className}`}>
      {/* 1. Sentinel element cho IntersectionObserver (chỉ render khi còn trang và không lỗi) */}
      {hasMore && !errorMessage && sentinelRef && (
        <div
          ref={sentinelRef}
          className="h-2 w-full pointer-events-none opacity-0 select-none"
          aria-hidden="true"
          data-testid="orders-infinite-sentinel"
        />
      )}

      {/* 2. Trạng thái đang tải thêm (không thay thế danh sách bằng skeleton) */}
      {isLoadingMore && (
        <div
          role="status"
          aria-live="polite"
          className="py-3 flex items-center justify-center gap-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-xl border-0 animate-fadeIn"
          data-testid="orders-loading-more-indicator"
        >
          <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
          <span>Đang tải thêm đơn...</span>
        </div>
      )}

      {/* 3. Lỗi khi tải trang kèm nút Thử lại */}
      {errorMessage && !isLoadingMore && (
        <div
          role="alert"
          className="p-3 bg-rose-50 rounded-xl border border-rose-200 text-xs text-rose-600 flex items-center justify-between gap-2 shadow-2xs"
          data-testid="orders-load-more-error"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span className="truncate">{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={onRetry || onLoadMore}
            className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-semibold text-xs shrink-0 hover:bg-rose-700 active:scale-95 transition-all flex items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {/* 4. Nút bấm thủ công "Tải thêm" làm fallback (chỉ hiện khi còn trang, không lỗi và không đang tải) */}
      {hasMore && !isLoadingMore && !errorMessage && (
        <div className="pt-1 text-center">
          <button
            type="button"
            onClick={onLoadMore}
            className="w-full h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.99] text-sm font-semibold text-[#1B6B56] transition-all flex items-center justify-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B56] shadow-none"
            aria-label={loadMoreLabel}
            data-testid="orders-load-more-fallback-button"
          >
            <span>{loadMoreLabel}</span>
          </button>
        </div>
      )}

      {/* 5. Kết thúc danh sách khi đã duyệt hết toàn bộ đơn hàng */}
      {!hasMore && loadedCount > 0 && !errorMessage && (
        <div
          className="py-3 text-center text-xs font-normal text-slate-500 flex items-center justify-center gap-1.5 border-t border-slate-100 mt-2 select-none"
          data-testid="orders-end-of-list"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-[#1B6B56]" />
          <span className="tabular-nums">
            {totalCount !== null
              ? `Đã hiển thị toàn bộ ${totalCount} đơn hàng`
              : `Đã hiển thị tất cả ${loadedCount} đơn hàng`}
          </span>
        </div>
      )}
    </div>
  );
};

