import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from 'react';
import { iosToast } from '@/components/ui/Toast';
import {
  copyTextToClipboard,
  detectWebShareSupport,
  downloadPaymentQrImage,
  sharePaymentQrContent,
} from './payment-qr-actions';
import type { PaymentQrPanelProps } from './types';

const emptySubscribe = () => () => {};
const getClientShareSupport = () => detectWebShareSupport();
const getServerShareSupport = () => false;

const secondsUntil = (expiresAt: string | null | undefined) => {
  if (!expiresAt) return null;
  const milliseconds = Date.parse(expiresAt);
  return Number.isFinite(milliseconds) ? Math.max(0, Math.ceil((milliseconds - Date.now()) / 1000)) : null;
};

/**
 * Quản lý thao tác sao chép, lưu ảnh QR, chia sẻ và mở trang thanh toán
 * mà không giữ state đếm ngược mỗi giây trong PaymentQrPanel.
 */
export function usePaymentQrActions({
  amountVnd,
  reference,
  accountNumber,
  qrPayload,
  checkoutUrl,
  formattedAmount,
}: {
  amountVnd: number;
  reference?: string | null;
  accountNumber?: string | null;
  qrPayload?: string | null;
  checkoutUrl?: string | null;
  formattedAmount: string;
}) {
  const [copiedAmount, setCopiedAmount] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [isDownloadingQr, setIsDownloadingQr] = useState(false);
  const [isSharingQr, setIsSharingQr] = useState(false);
  const canShare = useSyncExternalStore(
    emptySubscribe,
    getClientShareSupport,
    getServerShareSupport,
  );
  const [bankAppOpenError, setBankAppOpenError] = useState(false);

  const timersRef = useRef(new Set<ReturnType<typeof setTimeout>>());
  const activeRef = useRef(false);

  useEffect(() => {
    activeRef.current = true;
    const timers = timersRef.current;
    return () => {
      activeRef.current = false;
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, []);

  const scheduleReset = useCallback((setter: (value: boolean) => void) => {
    const timer = setTimeout(() => {
      timersRef.current.delete(timer);
      if (activeRef.current) setter(false);
    }, 2000);
    timersRef.current.add(timer);
  }, []);

  const handleCopyAmount = useCallback(async () => {
    const ok = await copyTextToClipboard(String(amountVnd));
    if (!activeRef.current) return;
    if (ok) {
      setCopiedAmount(true);
      scheduleReset(setCopiedAmount);
      iosToast.success('Đã sao chép số tiền', formattedAmount);
    } else {
      iosToast.error('Không thể tự động sao chép', 'Vui lòng sao chép số tiền thủ công.');
    }
  }, [amountVnd, formattedAmount, scheduleReset]);

  const handleCopyAccount = useCallback(async () => {
    if (!accountNumber) return;
    const ok = await copyTextToClipboard(accountNumber);
    if (!activeRef.current) return;
    if (ok) {
      setCopiedAccount(true);
      scheduleReset(setCopiedAccount);
      iosToast.success('Đã sao chép số tài khoản', accountNumber);
    } else {
      iosToast.error('Không thể tự động sao chép', 'Vui lòng nhấn giữ số tài khoản để chép.');
    }
  }, [accountNumber, scheduleReset]);

  const handleCopyReference = useCallback(async () => {
    if (!reference) return;
    const ok = await copyTextToClipboard(reference);
    if (!activeRef.current) return;
    if (ok) {
      setCopiedRef(true);
      scheduleReset(setCopiedRef);
      iosToast.success('Đã sao chép nội dung chuyển khoản', reference);
    } else {
      iosToast.error('Không thể tự động sao chép', 'Vui lòng nhấn giữ nội dung để chép.');
    }
  }, [reference, scheduleReset]);

  const handleDownloadQr = useCallback(async () => {
    if (isDownloadingQr) return;
    setIsDownloadingQr(true);
    try {
      const ok = await downloadPaymentQrImage({
        qrPayload,
        checkoutUrl,
        filename: reference ? `VietQR_${reference}` : 'VietQR_PhoViet',
      });
      if (!activeRef.current) return;
      if (ok) {
        iosToast.success('Đã lưu mã QR', 'Mở ứng dụng ngân hàng và chọn ảnh vừa lưu để quét.');
      } else {
        iosToast.error('Chưa thể lưu ảnh QR', 'Bạn có thể phóng to mã QR và chụp ảnh màn hình.');
      }
    } finally {
      if (activeRef.current) setIsDownloadingQr(false);
    }
  }, [isDownloadingQr, qrPayload, checkoutUrl, reference]);

  const handleShareQr = useCallback(async () => {
    if (isSharingQr) return;
    setIsSharingQr(true);
    try {
      const result = await sharePaymentQrContent({
        qrPayload,
        checkoutUrl,
        amountFormatted: formattedAmount,
        reference,
        filename: reference ? `VietQR_${reference}` : 'VietQR_PhoViet',
      });
      if (!activeRef.current) return;
      if (result === 'shared') {
        iosToast.success('Đã chia sẻ mã QR');
      } else if (result === 'failed' || result === 'unsupported') {
        iosToast.warning('Chưa thể chia sẻ trực tiếp', 'Hãy dùng nút Lưu mã QR hoặc mở trang thanh toán.');
      }
    } finally {
      if (activeRef.current) setIsSharingQr(false);
    }
  }, [isSharingQr, qrPayload, checkoutUrl, formattedAmount, reference]);

  const handleOpenCheckout = useCallback(() => {
    if (!checkoutUrl || typeof window === 'undefined') return;
    setBankAppOpenError(false);
    try {
      const opened = window.open(checkoutUrl, '_blank', 'noopener,noreferrer');
      if (!opened) {
        setBankAppOpenError(true);
      }
    } catch {
      setBankAppOpenError(true);
    }
  }, [checkoutUrl]);

  const dismissBankAppError = useCallback(() => {
    setBankAppOpenError(false);
  }, []);

  return {
    copiedAmount,
    copiedRef,
    copiedAccount,
    isDownloadingQr,
    isSharingQr,
    canShare,
    bankAppOpenError,
    handleCopyAmount,
    handleCopyAccount,
    handleCopyReference,
    handleDownloadQr,
    handleShareQr,
    handleOpenCheckout,
    dismissBankAppError,
  };
}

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
    const ok = await copyTextToClipboard(String(amountVnd));
    if (!active.current || !ok) return;
    setCopiedAmount(true);
    const timer = setTimeout(() => { copyTimers.current.delete(timer); setCopiedAmount(false); }, 2000);
    copyTimers.current.add(timer);
  }, [amountVnd]);

  const handleCopyReference = useCallback(async () => {
    if (!reference) return;
    const ok = await copyTextToClipboard(reference);
    if (!active.current || !ok) return;
    setCopiedRef(true);
    const timer = setTimeout(() => { copyTimers.current.delete(timer); setCopiedRef(false); }, 2000);
    copyTimers.current.add(timer);
  }, [reference]);

  return { copiedAmount, copiedRef, remainingSeconds, handleCopyAmount, handleCopyReference };
}
