'use client';

import { useEffect } from 'react';

// Reference counter để tránh unlock sớm khi có nhiều drawer / dialog lồng nhau
let activeLocksCount = 0;
let originalHtmlOverflow = '';
let originalBodyOverflow = '';
let originalBodyPaddingRight = '';

/**
 * useScrollLock — Tự động khóa cuộn trang (ẩn scroll của <html> và <body>)
 * khi drawer / sheet / dialog được mở.
 *
 * Tính năng chính:
 * 1. Ẩn thanh cuộn cả trên <html> và <body> (overflow: hidden).
 * 2. Ngăn chặn layout shift trên desktop bằng cách bù padding-right tương ứng với độ rộng scrollbar.
 * 3. Hỗ trợ nesting (nhiều lớp drawer / modal mở cùng lúc) qua activeLocksCount.
 * 4. Tự động phục hồi trạng thái scroll ban đầu khi tất cả drawer đã đóng hoặc unmount.
 * 5. An toàn 100% với môi trường SSR.
 */
export function useScrollLock(lock: boolean = true): void {
  useEffect(() => {
    if (!lock || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    if (activeLocksCount === 0) {
      // Lưu lại giá trị overflow và paddingRight ban đầu
      originalHtmlOverflow = document.documentElement.style.overflow;
      originalBodyOverflow = document.body.style.overflow;
      originalBodyPaddingRight = document.body.style.paddingRight;

      // Đo kích thước scrollbar desktop để chống layout shift
      const scrollBarWidth = window.innerWidth - document.documentElement.clientWidth;

      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';

      if (scrollBarWidth > 0) {
        document.body.style.paddingRight = `${scrollBarWidth}px`;
      }
    }

    activeLocksCount++;

    return () => {
      activeLocksCount = Math.max(0, activeLocksCount - 1);

      if (activeLocksCount === 0) {
        document.documentElement.style.overflow = originalHtmlOverflow;
        document.body.style.overflow = originalBodyOverflow;
        document.body.style.paddingRight = originalBodyPaddingRight;
      }
    };
  }, [lock]);
}

/**
 * Helper hỗ trợ kiểm thử đơn vị hoặc reset thủ công khi cần
 */
export function getActiveScrollLocksCount(): number {
  return activeLocksCount;
}

export function resetScrollLocks(): void {
  activeLocksCount = 0;
  if (typeof document !== 'undefined') {
    document.documentElement.style.overflow = originalHtmlOverflow;
    document.body.style.overflow = originalBodyOverflow;
    document.body.style.paddingRight = originalBodyPaddingRight;
  }
}
