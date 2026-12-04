"use client";

import { useEffect } from "react";

type SafariTouchEvent = TouchEvent & {
  scale?: number;
};

const ZOOM_KEY_SET = new Set(["+", "=", "-", "_", "0", "Add", "Subtract"]);

export function shouldPreventTouchMoveZoom(
  touchCount: number,
  scale?: number,
): boolean {
  return touchCount > 1 || (typeof scale === "number" && scale !== 1);
}

export function shouldPreventWheelZoom(
  ctrlKey: boolean,
  metaKey: boolean,
): boolean {
  return ctrlKey || metaKey;
}

export function shouldPreventKeyZoom(
  key: string,
  ctrlKey: boolean,
  metaKey: boolean,
): boolean {
  return (ctrlKey || metaKey) && ZOOM_KEY_SET.has(key);
}

/**
 * DisableZoomGuard — Chặn zoom bằng cử chỉ cảm ứng đa điểm (iOS Safari gesture / pinch),
 * trackpad Ctrl/Cmd + wheel và phím tắt Ctrl/Cmd + (+/- / 0) trên toàn bộ màn hình.
 */
export function DisableZoomGuard(): null {
  useEffect(() => {
    const preventGesture = (event: Event) => {
      event.preventDefault();
    };

    const preventPinchTouchMove = (event: TouchEvent) => {
      const safariEvent = event as SafariTouchEvent;
      if (shouldPreventTouchMoveZoom(event.touches.length, safariEvent.scale)) {
        event.preventDefault();
      }
    };

    const preventWheelZoom = (event: WheelEvent) => {
      if (shouldPreventWheelZoom(event.ctrlKey, event.metaKey)) {
        event.preventDefault();
      }
    };

    const preventKeyboardZoom = (event: KeyboardEvent) => {
      if (shouldPreventKeyZoom(event.key, event.ctrlKey, event.metaKey)) {
        event.preventDefault();
      }
    };

    const passiveFalse: AddEventListenerOptions = { passive: false };

    document.addEventListener("gesturestart", preventGesture, passiveFalse);
    document.addEventListener("gesturechange", preventGesture, passiveFalse);
    document.addEventListener("gestureend", preventGesture, passiveFalse);
    document.addEventListener("touchmove", preventPinchTouchMove, passiveFalse);
    window.addEventListener("wheel", preventWheelZoom, passiveFalse);
    window.addEventListener("keydown", preventKeyboardZoom);

    return () => {
      document.removeEventListener("gesturestart", preventGesture);
      document.removeEventListener("gesturechange", preventGesture);
      document.removeEventListener("gestureend", preventGesture);
      document.removeEventListener("touchmove", preventPinchTouchMove);
      window.removeEventListener("wheel", preventWheelZoom);
      window.removeEventListener("keydown", preventKeyboardZoom);
    };
  }, []);

  return null;
}
