import { useEffect, useRef, useState } from 'react';
import { revealOwnerTablePin, rotateOwnerTablePin, MenuApiError } from '@/features/owner/api-client';
import type { TableDetailDialogProps } from '../TableSessionDialog';
import { extractContiguousPin } from './table-pin-format';

/** Keeps credentials in ephemeral state and preserves owner command/version semantics. */
export function useOwnerSessionPin({
  table, onSessionUpdated, onRefresh, onRevealPin, onRotatePin, onMigrateLegacyPin,
}: TableDetailDialogProps) {
  const session = table.session;
  const [revealedPin, setRevealedPin] = useState<string | null>(null);
  const [isRevealing, setIsRevealing] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);
  const [copiedPin, setCopiedPin] = useState(false);
  const [isLegacySession, setIsLegacySession] = useState(session?.pinState === 'legacy');
  const [isMigrating, setIsMigrating] = useState(false);
  const [migrateError, setMigrateError] = useState<string | null>(null);
  const [currentVersion, setCurrentVersion] = useState(session?.version ?? 1);
  const [showRotateConfirm, setShowRotateConfirm] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);
  const rotateRequestIdRef = useRef<string | null>(null);
  const migrateRequestIdRef = useRef<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generation = useRef(0);

  useEffect(() => {
    generation.current += 1;
    rotateRequestIdRef.current = null;
    migrateRequestIdRef.current = null;
    return () => {
      generation.current += 1;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, [session?.id]);
  const [previousSessionId, setPreviousSessionId] = useState(session?.id);
  if (previousSessionId !== session?.id) {
    setPreviousSessionId(session?.id);
    setRevealedPin(null);
    setCopiedPin(false);
    setIsRevealing(false);
    setRevealError(null);
    setIsLegacySession(session?.pinState === 'legacy');
    setCurrentVersion(session?.version ?? 1);
    setIsMigrating(false);
    setMigrateError(null);
    setShowRotateConfirm(false);
    setIsRotating(false);
    setRotateError(null);
  }

  // Thao tác Hiện PIN
  const handleRevealPin = async () => {
    const commandGeneration = generation.current;
    if (isRevealing) return;
    if (!session) {
      setRevealError('Bàn chưa có phiên hoạt động.');
      return;
    }
    setIsRevealing(true);
    setRevealError(null);
    try {
      if (onRevealPin) {
        const res = await onRevealPin(table.id);
        if (commandGeneration !== generation.current) return;
        setRevealedPin(res.pin);
        setIsLegacySession(Boolean(res.isLegacy));
      } else {
        const res = await revealOwnerTablePin(session.id);
        if (commandGeneration !== generation.current) return;
        setRevealedPin(res.pin);
        setIsLegacySession(res.pinFormat !== 'numeric_6');
        if (res.sessionVersion) {
          setCurrentVersion(res.sessionVersion);
        }
      }
    } catch (err: unknown) {
      if (commandGeneration !== generation.current) return;
      if (err instanceof MenuApiError) {
        if (err.status === 404 || err.status === 410) {
          setRevealError('Phiên bàn đã kết thúc hoặc không tìm thấy.');
        } else if (err.status === 429) {
          setRevealError('Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.');
        } else {
          setRevealError(err.error.message || 'Không thể lấy mã PIN. Vui lòng thử lại.');
        }
      } else {
        setRevealError(
          err instanceof Error ? err.message : 'Không thể lấy mã PIN. Vui lòng thử lại.'
        );
      }
    } finally {
      if (commandGeneration === generation.current) setIsRevealing(false);
    }
  };

  // Thao tác Ẩn PIN
  const handleHidePin = () => {
    setRevealedPin(null);
    setCopiedPin(false);
  };

  // Sao chép PIN
  const handleCopyPin = async () => {
    const commandGeneration = generation.current;
    if (!revealedPin) return;
    try {
      const cleanDigits = extractContiguousPin(revealedPin);
      await navigator.clipboard.writeText(cleanDigits);
      if (commandGeneration !== generation.current) return;
      setCopiedPin(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedPin(false), 2000);
    } catch {
      // Fallback
    }
  };

  // Thao tác Tạo PIN mới
  const handleConfirmRotatePin = async () => {
    const commandGeneration = generation.current;
    if (isRotating) return;
    if (!session) {
      setRotateError('Bàn chưa có phiên hoạt động.');
      return;
    }
    setIsRotating(true);
    setRotateError(null);
    if (!rotateRequestIdRef.current) {
      rotateRequestIdRef.current = crypto.randomUUID();
    }
    const requestId = rotateRequestIdRef.current;
    const expectedVersion = currentVersion;

    try {
      if (onRotatePin) {
        const res = await onRotatePin(table.id);
        if (commandGeneration !== generation.current) return;
        setRevealedPin(res.pin);
        setIsLegacySession(false);
      } else {
        const res = await rotateOwnerTablePin(session.id, {
          requestId,
          expectedVersion,
          confirm: true,
        });
        if (commandGeneration !== generation.current) return;
        setRevealedPin(res.pin);
        setIsLegacySession(false);
        setCurrentVersion(res.sessionVersion);
        onSessionUpdated?.(table.id, res);
        onRefresh?.();
      }
      rotateRequestIdRef.current = null;
      setShowRotateConfirm(false);
    } catch (err: unknown) {
      if (commandGeneration !== generation.current) return;
      if (err instanceof MenuApiError) {
        if (err.status === 409) {
          rotateRequestIdRef.current = null;
          setRotateError('Xung đột phiên bàn hoặc phiên đã thay đổi. Vui lòng thử lại sau.');
          onRefresh?.();
        } else if (err.status === 429) {
          setRotateError('Bạn thao tác quá nhanh. Vui lòng đợi một lát.');
        } else {
          setRotateError(err.error.message || 'Không thể tạo PIN mới. Vui lòng thử lại.');
        }
      } else {
        setRotateError(
          err instanceof Error ? err.message : 'Không thể tạo PIN mới. Vui lòng thử lại.'
        );
      }
    } finally {
      if (commandGeneration === generation.current) setIsRotating(false);
    }
  };

  // Thao tác Chuyển đổi Legacy sang PIN 6 số
  const handleMigrateLegacy = async () => {
    const commandGeneration = generation.current;
    if (isMigrating) return;
    if (!session) {
      setMigrateError('Bàn chưa có phiên hoạt động.');
      return;
    }
    setIsMigrating(true);
    setMigrateError(null);
    if (!migrateRequestIdRef.current) {
      migrateRequestIdRef.current = crypto.randomUUID();
    }
    const requestId = migrateRequestIdRef.current;
    const expectedVersion = currentVersion;

    try {
      if (onMigrateLegacyPin) {
        const res = await onMigrateLegacyPin(table.id);
        if (commandGeneration !== generation.current) return;
        setRevealedPin(res.pin);
        setIsLegacySession(false);
      } else {
        const res = await rotateOwnerTablePin(session.id, {
          requestId,
          expectedVersion,
          confirm: true,
        });
        if (commandGeneration !== generation.current) return;
        setRevealedPin(res.pin);
        setIsLegacySession(false);
        setCurrentVersion(res.sessionVersion);
        onSessionUpdated?.(table.id, res);
        onRefresh?.();
      }
      migrateRequestIdRef.current = null;
    } catch (err: unknown) {
      if (commandGeneration !== generation.current) return;
      if (err instanceof MenuApiError) {
        if (err.status === 409) {
          migrateRequestIdRef.current = null;
          setMigrateError('Xung đột phiên bàn hoặc phiên đã thay đổi. Vui lòng thử lại.');
          onRefresh?.();
        } else {
          setMigrateError(err.error.message || 'Không thể chuyển đổi sang PIN 6 số. Vui lòng thử lại.');
        }
      } else {
        setMigrateError(
          err instanceof Error ? err.message : 'Không thể chuyển đổi sang PIN 6 số. Vui lòng thử lại.'
        );
      }
    } finally {
      if (commandGeneration === generation.current) setIsMigrating(false);
    }
  };

  return {
    revealedPin, setRevealedPin, isRevealing, revealError, copiedPin,
    isLegacySession, isMigrating, migrateError, showRotateConfirm, setShowRotateConfirm,
    isRotating, rotateError, setRotateError, handleRevealPin, handleHidePin, handleCopyPin,
    handleConfirmRotatePin, handleMigrateLegacy,
  };
}
