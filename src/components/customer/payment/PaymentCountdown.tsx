"use client";

import React, { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";

const secondsUntil = (expiresAt: string | null | undefined): number | null => {
  if (!expiresAt) return null;
  const milliseconds = Date.parse(expiresAt);
  return Number.isFinite(milliseconds)
    ? Math.max(0, Math.ceil((milliseconds - Date.now()) / 1000))
    : null;
};

const formatCountdown = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
};

export interface PaymentCountdownProps {
  expiresAt?: string | null;
  isExpired?: boolean;
  onExpired?: () => void;
  className?: string;
}

/**
 * PaymentCountdown — Bộ đếm ngược tách riêng (React.memo) để chỉ component nhỏ này
 * re-render mỗi giây, tránh làm re-render toàn bộ Bottom Sheet hay ảnh QR.
 */
export const PaymentCountdown: React.FC<PaymentCountdownProps> = React.memo(
  ({ expiresAt, isExpired = false, onExpired, className = "" }) => {
    const [countdown, setCountdown] = useState(() => ({
      expiresAt,
      seconds: secondsUntil(expiresAt),
    }));

    const remainingSeconds =
      countdown.expiresAt === expiresAt
        ? countdown.seconds
        : secondsUntil(expiresAt);

    const callbackRef = useRef(onExpired);
    const notifiedExpiryRef = useRef<string | null>(null);
    useEffect(() => {
      callbackRef.current = onExpired;
    }, [onExpired]);

    useEffect(() => {
      if (!expiresAt || isExpired) return;
      let interval: ReturnType<typeof setInterval> | undefined;
      const update = () => {
        const remaining = secondsUntil(expiresAt);
        setCountdown({ expiresAt, seconds: remaining });
        if (remaining === null) return 0;
        if (remaining <= 0) {
          if (interval) clearInterval(interval);
          if (notifiedExpiryRef.current !== expiresAt) {
            notifiedExpiryRef.current = expiresAt;
            callbackRef.current?.();
          }
        }
        return remaining;
      };

      if (update() > 0) {
        interval = setInterval(update, 1000);
      }
      return () => {
        if (interval) clearInterval(interval);
      };
    }, [expiresAt, isExpired]);

    if (!expiresAt && !isExpired) return null;

    const isTimeOver =
      isExpired || (remainingSeconds !== null && remainingSeconds <= 0);
    const isLowTime =
      !isTimeOver &&
      remainingSeconds !== null &&
      remainingSeconds <= 120 &&
      remainingSeconds > 0;

    return (
      <div
        role="timer"
        aria-live="off"
        aria-label={
          isTimeOver
            ? "Mã thanh toán đã hết hạn"
            : `Thời gian còn hiệu lực ${remainingSeconds !== null ? formatCountdown(remainingSeconds) : ""}`
        }
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold tabular-nums transition-colors duration-200 motion-reduce:transition-none ${
          isTimeOver
            ? "bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]"
            : isLowTime
              ? "bg-[#FFFAEB] text-[#B54708] border-[#F79009]/50"
              : "bg-[#E8F4F0] text-[#1D725E] border-[#C6E7DC]"
        } ${className}`}
      >
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        {isTimeOver ? (
          <span>Đã hết hạn</span>
        ) : (
          <span>
            Hiệu lực{" "}
            <strong className="font-bold">
              {remainingSeconds !== null
                ? formatCountdown(remainingSeconds)
                : "--:--"}
            </strong>
          </span>
        )}
      </div>
    );
  },
);

PaymentCountdown.displayName = "PaymentCountdown";
