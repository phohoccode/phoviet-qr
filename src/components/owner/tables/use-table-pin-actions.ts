import { useEffect, useRef, useState } from 'react';
import type { OwnerTableBillSettlementProps } from './billing-types';
import { revealOwnerTablePin, rotateOwnerTablePin } from '@/features/owner/api-client';
import { extractContiguousPin } from './table-pin-format';

type Input = Pick<OwnerTableBillSettlementProps,
  'table' | 'onRevealPin' | 'onRotatePin' | 'onSessionUpdated'
>;

/** Explicit private PIN delivery/rotation; never changes session expiry locally. */
export function useTablePinActions({ table, onRevealPin, onRotatePin, onSessionUpdated }: Input) {
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);
  const session = table.session;
  const [revealedPin, setRevealedPin] = useState<string | null>(null);
  const [isRevealing, setIsRevealing] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);
  const [copiedPin, setCopiedPin] = useState(false);
  const [currentVersion, setCurrentVersion] = useState<number>(session?.version ?? 1);
  const [showRotateConfirm, setShowRotateConfirm] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);
  const rotateRequestIdRef = useRef<string | null>(null);

  const handleRevealPin = async () => {
    if (isRevealing || !session) return;
    setIsRevealing(true);
    setRevealError(null);
    try {
      if (onRevealPin) {
        const res = await onRevealPin(table.id);
        setRevealedPin(res.pin);
      } else {
        const res = await revealOwnerTablePin(session.id);
        setRevealedPin(res.pin);
        if (res.sessionVersion) setCurrentVersion(res.sessionVersion);
      }
    } catch (err: unknown) {
      setRevealError(err instanceof Error ? err.message : 'Không thể tải mã PIN.');
    } finally {
      setIsRevealing(false);
    }
  };

  const handleCopyPin = async () => {
    if (!revealedPin) return;
    try {
      await navigator.clipboard.writeText(extractContiguousPin(revealedPin));
      setCopiedPin(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedPin(false), 2000);
    } catch {
      // fallback
    }
  };

  const handleRotatePin = async () => {
    if (isRotating || !session) return;
    setIsRotating(true);
    setRotateError(null);
    if (!rotateRequestIdRef.current) rotateRequestIdRef.current = crypto.randomUUID();
    const requestId = rotateRequestIdRef.current;
    try {
      if (onRotatePin) {
        const res = await onRotatePin(table.id);
        setRevealedPin(res.pin);
      } else {
        const res = await rotateOwnerTablePin(session.id, {
          requestId,
          expectedVersion: currentVersion,
          confirm: true,
        });
        setRevealedPin(res.pin);
        setCurrentVersion(res.sessionVersion);
        onSessionUpdated?.(table.id, res);
      }
      setShowRotateConfirm(false);
      rotateRequestIdRef.current = null;
    } catch (err: unknown) {
      setRotateError(err instanceof Error ? err.message : 'Không thể tạo PIN mới.');
    } finally {
      setIsRotating(false);
    }
  };

  return {
    revealedPin, setRevealedPin, isRevealing, revealError, copiedPin,
    showRotateConfirm, setShowRotateConfirm, isRotating, rotateError,
    handleRevealPin, handleCopyPin, handleRotatePin,
  };
}
