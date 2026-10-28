import { useState, useEffect, useRef, useCallback } from 'react';
import type { PaymentQrPanelProps } from './types';

const secondsUntil = (expiresAt: string | null | undefined) => {
  if (!expiresAt) return null;
  const milliseconds = Date.parse(expiresAt);
  return Number.isFinite(milliseconds) ? Math.max(0, Math.ceil((milliseconds - Date.now()) / 1000)) : null;
};

/** Local countdown/clipboard only; expiration requests a server check, never marks payment paid. */
export function usePaymentQrPresentation({
  amountVnd, reference, expiresAt, isExpired = false, onExpired,
}: PaymentQrPanelProps) {
  const [copiedAmount, setCopiedAmount] = useState<boolean>(false);
  const [copiedRef, setCopiedRef] = useState<boolean>(false);
  const [countdown, setCountdown] = useState(() => ({ expiresAt, seconds: secondsUntil(expiresAt) }));
  // A refreshed deadline must not reuse the previous QR's zero countdown,
  // including the render before effects run.
  const remainingSeconds = countdown.expiresAt === expiresAt ? countdown.seconds : secondsUntil(expiresAt);

  const copyTimers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const active = useRef(false);
  const callback = useRef(onExpired);
  const notifiedExpiry = useRef<string | null>(null);
  useEffect(() => { callback.current = onExpired; }, [onExpired]);
  useEffect(() => {
    active.current = true;
    const timers = copyTimers.current;
    return () => { active.current = false; timers.forEach(clearTimeout); timers.clear(); };
  }, []);

  useEffect(() => {
    if (!expiresAt || isExpired) return;
    let interval: ReturnType<typeof setInterval> | undefined;
    const update = () => {
      const remaining = secondsUntil(expiresAt);
      setCountdown({ expiresAt, seconds: remaining });
      if (remaining === null) return 0;
      if (remaining <= 0) {
        if (interval) clearInterval(interval);
        if (notifiedExpiry.current !== expiresAt) {
          notifiedExpiry.current = expiresAt;
          callback.current?.();
        }
      }
      return remaining;
    };
    if (update() > 0) interval = setInterval(update, 1000);
    return () => { if (interval) clearInterval(interval); };
  }, [expiresAt, isExpired]);

  const handleCopyAmount = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(String(amountVnd));
      if (!active.current) return;
      setCopiedAmount(true);
      const timer = setTimeout(() => { copyTimers.current.delete(timer); setCopiedAmount(false); }, 2000);
      copyTimers.current.add(timer);
    } catch {
      // fallback
    }
  }, [amountVnd]);

  const handleCopyReference = useCallback(async () => {
    if (!reference) return;
    try {
      await navigator.clipboard.writeText(reference);
      if (!active.current) return;
      setCopiedRef(true);
      const timer = setTimeout(() => { copyTimers.current.delete(timer); setCopiedRef(false); }, 2000);
      copyTimers.current.add(timer);
    } catch {
      // fallback
    }
  }, [reference]);

  return { copiedAmount, copiedRef, remainingSeconds, handleCopyAmount, handleCopyReference };
}
