'use client';

import { useEffect, useRef, useState } from 'react';

export interface UseScrollRevealOptions {
  /** Ngưỡng phần tử xuất hiện trong viewport để kích hoạt (0.1 - 0.2) */
  threshold?: number;
  /** Root margin để kích hoạt sớm một chút trước khi phần tử chạm mép màn hình */
  rootMargin?: string;
  /** Chỉ animate một lần khi cuộn tới (true: không lặp lại gây rối mắt) */
  once?: boolean;
}

/**
 * useScrollReveal — Hook kích hoạt Scroll Reveal mượt mà bằng IntersectionObserver.
 * - Animate 1 lần khi cuộn vào viewport (once: true).
 * - Tự động fallback hiển thị (isVisible: true) khi SSR, lỗi JS hoặc không hỗ trợ IntersectionObserver.
 * - Tuân thủ tuyệt đối prefers-reduced-motion: reduce.
 */
export function useScrollReveal<T extends HTMLElement = HTMLDivElement>(
  options: UseScrollRevealOptions = {}
) {
  const { threshold = 0.15, rootMargin = '0px 0px -40px 0px', once = true } = options;
  const ref = useRef<T | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Tuân thủ prefers-reduced-motion hoặc khi browser không hỗ trợ IntersectionObserver
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const timer = setTimeout(() => setIsVisible(true), 0);
      return () => clearTimeout(timer);
    }

    const node = ref.current;
    if (!node) {
      const timer = setTimeout(() => setIsVisible(true), 0);
      return () => clearTimeout(timer);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          if (once) {
            observer.unobserve(entry.target);
          }
        } else if (!once) {
          setIsVisible(false);
        }
      },
      {
        threshold,
        rootMargin,
      }
    );

    observer.observe(node);

    return () => {
      observer.disconnect();
    };
  }, [threshold, rootMargin, once]);

  return { ref, isVisible };
}
