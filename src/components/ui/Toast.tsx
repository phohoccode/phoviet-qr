"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";

export type ToastVariant = "success" | "error" | "warning" | "info";

export interface ToastData {
  id?: string | number;
  type: ToastVariant;
  message: string;
  description?: string;
}

export const IOS_TOAST_DURATION_MS = 3000;
const EXIT_ANIMATION_MS = 220;
const SWIPE_DISMISS_THRESHOLD_PX = -24;

const ICON_MAP: Record<ToastVariant, React.ReactNode> = {
  success: (
    <CheckCircle2
      className="w-[18px] h-[18px] text-[#34C759] shrink-0"
      aria-hidden="true"
    />
  ),
  error: (
    <XCircle
      className="w-[18px] h-[18px] text-[#FF3B30] shrink-0"
      aria-hidden="true"
    />
  ),
  warning: (
    <AlertTriangle
      className="w-[18px] h-[18px] text-[#FF9500] shrink-0"
      aria-hidden="true"
    />
  ),
  info: (
    <Info
      className="w-[18px] h-[18px] text-[#007AFF] shrink-0"
      aria-hidden="true"
    />
  ),
};

export interface ToastProps {
  toast: ToastData | null;
  onDismiss?: () => void;
  durationMs?: number;
  className?: string;
}

/**
 * Toast — Thông báo nổi chuẩn iOS Dynamic Island & Apple HIG.
 * - Vị trí top-center (cách mép trên 16px, hỗ trợ safe-area-inset-top).
 * - Bo tròn viên thuốc (rounded-full cho 1 dòng, rounded-[22px] khi có mô tả phụ), co giãn w-fit max-w-[90vw].
 * - Kính mờ glassmorphism (bg-white/80 dark:bg-neutral-900/85 backdrop-blur-xl, viền 1px mảnh, bóng mềm).
 * - Chuyển động lò xo (spring), tự ẩn sau 3 giây, hỗ trợ vuốt lên để tắt, không có nút [X].
 */
export const Toast: React.FC<ToastProps> = ({
  toast,
  onDismiss,
  durationMs = IOS_TOAST_DURATION_MS,
  className = "",
}) => {
  const [isLeaving, setIsLeaving] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const pointerStartYRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  const triggerDismiss = useCallback(() => {
    clearTimers();
    setIsLeaving(true);
    exitTimerRef.current = setTimeout(() => {
      setIsLeaving(false);
      setDragOffsetY(0);
      onDismiss?.();
    }, EXIT_ANIMATION_MS);
  }, [clearTimers, onDismiss]);

  const toastKey = toast ? `${toast.id ?? ""}:${toast.type}:${toast.message}:${toast.description ?? ""}` : null;
  const [prevKey, setPrevKey] = useState<string | null>(toastKey);
  if (toastKey !== prevKey) {
    setPrevKey(toastKey);
    if (isLeaving) setIsLeaving(false);
    if (dragOffsetY !== 0) setDragOffsetY(0);
  }

  useEffect(() => {
    clearTimers();
    if (!toast) return;

    dismissTimerRef.current = setTimeout(() => {
      triggerDismiss();
    }, durationMs);

    return clearTimers;
  }, [toast, toastKey, durationMs, clearTimers, triggerDismiss]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartYRef.current = e.clientY;
    isDraggingRef.current = true;
    clearTimers();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Bỏ qua trong môi trường test không hỗ trợ setPointerCapture
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || pointerStartYRef.current === null) return;
    const deltaY = e.clientY - pointerStartYRef.current;
    // Vuốt lên tự do, kéo xuống có độ đàn hồi nhẹ kiểu iOS Dynamic Island
    const nextOffset = deltaY < 0 ? Math.max(-72, deltaY) : Math.min(12, deltaY * 0.2);
    setDragOffsetY(nextOffset);
  };

  const handlePointerEnd = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    pointerStartYRef.current = null;

    if (dragOffsetY <= SWIPE_DISMISS_THRESHOLD_PX) {
      triggerDismiss();
      return;
    }

    setDragOffsetY(0);
    if (toast) {
      dismissTimerRef.current = setTimeout(() => {
        triggerDismiss();
      }, durationMs);
    }
  };

  if (!toast) return null;

  const hasDescription = Boolean(toast.description && toast.description.trim().length > 0);
  const dragOpacity = dragOffsetY < 0 ? Math.max(0.25, 1 + dragOffsetY / 72) : undefined;

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 top-[calc(env(safe-area-inset-top,0px)+16px)] z-[100] w-fit max-w-[90vw] pointer-events-none"
      data-testid="ios-toast-container"
    >
      <div
        key={toastKey ?? "active-toast"}
        role="status"
        aria-live={toast.type === "error" ? "assertive" : "polite"}
        data-testid={`ios-toast-${toast.type}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        style={
          dragOffsetY !== 0
            ? {
                transform: `translate3d(0, ${dragOffsetY}px, 0)`,
                opacity: dragOpacity,
                transition: "none",
              }
            : undefined
        }
        className={`pointer-events-auto font-ios touch-pan-x select-none cursor-grab active:cursor-grabbing w-fit max-w-[90vw] flex items-center gap-2.5 bg-white/80 dark:bg-neutral-900/85 backdrop-blur-xl border border-black/5 dark:border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.12)] dark:shadow-[0_10px_34px_rgba(0,0,0,0.45)] ${
          hasDescription ? "rounded-[22px] px-4 py-2.5" : "rounded-full pl-3.5 pr-4 py-2"
        } ${isLeaving ? "animate-ios-toast-out" : "animate-ios-toast-in"} ${className}`}
      >
        <span className="shrink-0 flex items-center justify-center">
          {ICON_MAP[toast.type]}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] sm:text-[14px] font-semibold text-neutral-900 dark:text-neutral-50 leading-snug tracking-[-0.01em] truncate">
            {toast.message}
          </p>
          {hasDescription && (
            <p className="text-[12px] font-normal text-neutral-500 dark:text-neutral-400 leading-snug mt-0.5 line-clamp-2">
              {toast.description}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Global Pub/Sub Store + Hook dùng chung toàn dự án
// ============================================================================

let globalToast: ToastData | null = null;
let globalSeq = 0;
const toastListeners = new Set<() => void>();

function notifyToastListeners() {
  for (const listener of toastListeners) {
    listener();
  }
}

export function publishIosToast(
  type: ToastVariant,
  message: string,
  description?: string,
): void {
  globalToast = {
    id: ++globalSeq,
    type,
    message,
    ...(description ? { description } : {}),
  };
  notifyToastListeners();
}

export function dismissIosToast(): void {
  globalToast = null;
  notifyToastListeners();
}

export const iosToast = {
  show: publishIosToast,
  success: (message: string, description?: string) =>
    publishIosToast("success", message, description),
  error: (message: string, description?: string) =>
    publishIosToast("error", message, description),
  warning: (message: string, description?: string) =>
    publishIosToast("warning", message, description),
  info: (message: string, description?: string) =>
    publishIosToast("info", message, description),
  dismiss: dismissIosToast,
};

function subscribeGlobalToast(listener: () => void): () => void {
  toastListeners.add(listener);
  return () => {
    toastListeners.delete(listener);
  };
}

function getGlobalToastSnapshot(): ToastData | null {
  return globalToast;
}

/**
 * Toaster — Container toàn cục đặt ở RootLayout để hỗ trợ gọi iosToast từ mọi nơi.
 */
export const Toaster: React.FC = () => {
  const activeToast = useSyncExternalStore(
    subscribeGlobalToast,
    getGlobalToastSnapshot,
    () => null,
  );
  return <Toast toast={activeToast} onDismiss={dismissIosToast} />;
};

/**
 * useToastState — Hook quản lý state toast chuẩn iOS cục bộ cho từng view.
 */
export function useToastState() {
  const [toast, setToastState] = useState<ToastData | null>(null);
  const seqRef = useRef(0);

  const showToast = useCallback(
    (type: ToastVariant, message: string, description?: string) => {
      seqRef.current += 1;
      setToastState({
        id: seqRef.current,
        type,
        message,
        ...(description ? { description } : {}),
      });
    },
    [],
  );

  const dismissToast = useCallback(() => {
    setToastState(null);
  }, []);

  const setToastCompat = useCallback(
    (
      next:
        | ToastData
        | null
        | ((prev: ToastData | null) => ToastData | null),
    ) => {
      setToastState((prev) => {
        const resolved = typeof next === "function" ? next(prev) : next;
        if (!resolved) return null;
        seqRef.current += 1;
        return { ...resolved, id: resolved.id ?? seqRef.current };
      });
    },
    [],
  );

  return {
    toast,
    showToast,
    dismissToast,
    setToast: setToastCompat,
  };
}
