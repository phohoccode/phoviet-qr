'use client';

import { useCallback, useSyncExternalStore } from 'react';

let currentNow = 0;
let intervalId: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function startTickerIfNeeded() {
  if (intervalId !== null || listeners.size === 0 || typeof window === 'undefined') {
    return;
  }
  currentNow = Date.now();
  intervalId = setInterval(() => {
    currentNow = Date.now();
    for (const listener of listeners) {
      listener();
    }
  }, 1000);
}

function stopTickerIfIdle() {
  if (listeners.size === 0 && intervalId !== null) {
    clearInterval(intervalId);
    intervalId = null;
  }
}

function subscribeClock(listener: () => void): () => void {
  listeners.add(listener);
  startTickerIfNeeded();
  return () => {
    listeners.delete(listener);
    stopTickerIfIdle();
  };
}

const noopSubscribe = () => () => {};
const getClockSnapshot = () => currentNow;
const getServerClockSnapshot = () => 0;

/**
 * Đồng hồ 1 giây dùng chung cho toàn bộ màn hình KDS.
 * Chỉ duy trì tối đa 1 setInterval duy nhất khi có ít nhất 1 thẻ đăng ký,
 * và tự động giải phóng hoàn toàn khi màn hình bếp trống.
 */
export function useKitchenClock(enabled = true): number {
  const subscribe = useCallback(
    (listener: () => void) => (enabled ? subscribeClock(listener) : noopSubscribe()),
    [enabled],
  );
  return useSyncExternalStore(
    subscribe,
    enabled ? getClockSnapshot : getServerClockSnapshot,
    getServerClockSnapshot,
  );
}
