"use client";

import {
  useEffect,
  useRef,
  useState,
  useCallback,
  type RefObject,
} from "react";

export interface UseOrdersInfiniteScrollOptions {
  /** Tham chiếu tới scroll container nội bộ (không giả định window toàn cục) */
  containerRef: RefObject<HTMLElement | null>;
  /** Còn trang tiếp theo để tải hay không (nextCursor !== null) */
  hasMore: boolean;
  /** Đang trong quá trình tải thêm trang mới */
  isLoadingMore: boolean;
  /** Đang tải khởi tạo danh sách */
  isLoading: boolean;
  /** Đang làm mới dữ liệu nền */
  isRefreshing?: boolean;
  /** Có lỗi chặn hay không */
  hasError?: boolean;
  /** Callback kích hoạt tải thêm trang */
  onLoadMore: () => void | Promise<void>;
  /** Khoảng đệm kích hoạt sớm trước khi chạm đáy (mặc định 200px) */
  rootMargin?: string;
  /** Tỷ lệ hiển thị sentinel cần để kích hoạt (mặc định 0.05) */
  threshold?: number;
  /** Cho phép vô hiệu hóa tạm thời (ví dụ khi người dùng tắt tự động cuộn) */
  disabled?: boolean;
}

export interface UseOrdersInfiniteScrollReturn {
  /** Tham chiếu gắn vào thẻ sentinel nằm cuối danh sách */
  sentinelRef: RefObject<HTMLDivElement | null>;
  /** Trình duyệt có hỗ trợ IntersectionObserver hợp lệ hay không */
  isObserverSupported: boolean;
}

/**
 * useOrdersInfiniteScroll — Hook kích hoạt tự động tải thêm đơn khi cuộn gần đáy (P02).
 * - Sử dụng chính xác scroll container làm `root` thay vì chỉ phụ thuộc vào `window`.
 * - Tự động phát hiện và fallback nếu môi trường không hỗ trợ `IntersectionObserver`.
 * - Chống spam request và chống loop vô tận khi sentinel nằm trong tầm nhìn.
 */
export function useOrdersInfiniteScroll({
  containerRef,
  hasMore,
  isLoadingMore,
  isLoading,
  isRefreshing = false,
  hasError = false,
  onLoadMore,
  rootMargin = "200px 0px",
  threshold = 0.05,
  disabled = false,
}: UseOrdersInfiniteScrollOptions): UseOrdersInfiniteScrollReturn {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [isObserverSupported] = useState<boolean>(
    () => typeof window !== "undefined" && "IntersectionObserver" in window,
  );

  // Lưu trữ cờ trạng thái in-flight để ngăn kích hoạt nhiều lần liên tiếp
  const isTriggeringRef = useRef<boolean>(false);
  const onLoadMoreRef = useRef(onLoadMore);
  useEffect(() => {
    onLoadMoreRef.current = onLoadMore;
  }, [onLoadMore]);

  // Giải phóng cờ kích hoạt khi quá trình tải thêm hoàn tất
  useEffect(() => {
    if (!isLoadingMore) {
      isTriggeringRef.current = false;
    }
  }, [isLoadingMore]);

  const canLoadMore =
    hasMore &&
    !isLoadingMore &&
    !isLoading &&
    !isRefreshing &&
    !hasError &&
    !disabled;

  const handleIntersect = useCallback(
    (entries: IntersectionObserverEntry[]) => {
      const [entry] = entries;
      if (!entry || !entry.isIntersecting) return;

      if (canLoadMore && !isTriggeringRef.current) {
        isTriggeringRef.current = true;
        try {
          void onLoadMoreRef.current();
        } catch {
          isTriggeringRef.current = false;
        }
      }
    },
    [canLoadMore],
  );

  useEffect(() => {
    if (typeof window === "undefined" || !("IntersectionObserver" in window)) {
      return;
    }

    const sentinelEl = sentinelRef.current;
    if (!sentinelEl || !canLoadMore) return;

    const rootElement = containerRef.current;

    const observer = new IntersectionObserver(handleIntersect, {
      root: rootElement,
      rootMargin,
      threshold,
    });

    observer.observe(sentinelEl);

    return () => {
      observer.disconnect();
    };
  }, [containerRef, canLoadMore, handleIntersect, rootMargin, threshold]);

  return {
    sentinelRef,
    isObserverSupported,
  };
}
