import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { OwnerTableBillSettlementProps } from './billing-types';
import type { TableBillView } from '../../customer/bill/types';
import { closeEmptyOwnerSession, MenuApiError } from '@/features/owner/api-client';
import { getLifecycleErrorMessage, isStaleLifecycleError } from './table-lifecycle-view-model';

type Input = Pick<OwnerTableBillSettlementProps,
  'table' | 'onCloseSession' | 'onEndEmptySession' | 'onTableSessionClosed' | 'onRefreshBill' | 'onNotify'
> & {
  localBill: TableBillView | null;
  setActionBill: Dispatch<SetStateAction<TableBillView | null>>;
  setActionError: Dispatch<SetStateAction<string | null>>;
  handleAnimatedClose: () => void;
  onLocalBillMutation?: (bill: TableBillView) => void;
};

/** Explicit paid/empty close commands. All eligibility checks remain on the server. */
export function useTableSessionCloseActions({
  table, localBill, setActionBill, setActionError, handleAnimatedClose,
  onCloseSession, onEndEmptySession, onTableSessionClosed, onRefreshBill, onNotify, onLocalBillMutation,
}: Input) {
  const session = table.session;
  const [showConfirmEndEmpty, setShowConfirmEndEmpty] = useState(false);
  const [isSubmittingEndEmpty, setIsSubmittingEndEmpty] = useState(false);
  const [endEmptyError, setEndEmptyError] = useState<string | null>(null);
  const [isSubmittingClose, setIsSubmittingClose] = useState(false);
  const [showConfirmClose, setShowConfirmClose] = useState(false);
  const closeRequestIdRef = useRef<string | null>(null);
  const endEmptyRequestIdRef = useRef<string | null>(null);
  useEffect(() => { closeRequestIdRef.current = null; }, [session?.id]);

  const handleCloseSession = async () => {
    if (!session || isSubmittingClose) return;
    setIsSubmittingClose(true);
    setActionError(null);
    if (!closeRequestIdRef.current) closeRequestIdRef.current = crypto.randomUUID();
    const requestId = closeRequestIdRef.current;
    try {
      const version = localBill?.session.version ?? session.version;
      if (!onCloseSession) {
        throw new Error('Thao tác chưa khả dụng lúc này. Vui lòng thử lại.');
      }
      const res = await onCloseSession(session.id, version, requestId);
      if (res) {
        onLocalBillMutation?.(res);
        setActionBill(res);
        closeRequestIdRef.current = null;
      }
      setShowConfirmClose(false);
      onTableSessionClosed?.(table.id);
      onNotify?.('success', `Đã giải phóng ${table.label}`);
      await onRefreshBill?.();
      handleAnimatedClose();
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        closeRequestIdRef.current = null;
        if (err.status === 400 && err.error.code === 'INVALID_STATE_TRANSITION') {
          setActionError('Bàn chưa hoàn tất thanh toán. Vui lòng thu tiền trước khi đóng phiên.');
          await onRefreshBill?.();
        } else if (err.error.code === 'SESSION_ORDERS_OUTSTANDING') {
          setActionError('Còn món ăn chưa hoàn tất phục vụ. Không thể đóng phiên bàn.');
          await onRefreshBill?.();
        } else if (err.status === 409 || err.error.code === 'BILL_CHANGED') {
          setActionError('Dữ liệu bàn đã thay đổi từ thiết bị khác. Đang tải lại dữ liệu mới nhất...');
          await onRefreshBill?.();
        } else {
          setActionError(err.error.message || 'Không thể giải phóng bàn. Vui lòng thử lại.');
        }
      } else {
        setActionError(
          err instanceof Error ? err.message : 'Không thể giải phóng bàn. Vui lòng thử lại.'
        );
      }
    } finally {
      setIsSubmittingClose(false);
    }
  };

  // Lifecycle Fix01 & Fix02: Hành động Kết thúc Phiên trống / Hết hạn với Idempotency
  const handleEndEmptySession = async () => {
    if (!session || isSubmittingEndEmpty) return;
    setIsSubmittingEndEmpty(true);
    setEndEmptyError(null);
    if (!endEmptyRequestIdRef.current) endEmptyRequestIdRef.current = crypto.randomUUID();
    const requestId = endEmptyRequestIdRef.current;
    try {
      if (onEndEmptySession) {
        await onEndEmptySession(
          table.id,
          session.id,
          localBill?.session.version ?? session.version,
        );
      } else {
        const version = localBill?.session.version ?? session.version;
        const reason = session.pinState === 'expired' ? 'expired' : 'empty';
        await closeEmptyOwnerSession(session.id, {
          requestId,
          expectedVersion: Number(version),
          reason,
          confirm: true,
        });
      }
      endEmptyRequestIdRef.current = null;
      setShowConfirmEndEmpty(false);
      onTableSessionClosed?.(table.id);
      await onRefreshBill?.();
      handleAnimatedClose();
    } catch (err: unknown) {
      if (isStaleLifecycleError(err)) {
        endEmptyRequestIdRef.current = null;
        setShowConfirmEndEmpty(false);
        handleAnimatedClose();
        onRefreshBill?.();
      } else {
        setEndEmptyError(getLifecycleErrorMessage(err));
      }
    } finally {
      setIsSubmittingEndEmpty(false);
    }
  };

  return {
    showConfirmEndEmpty, setShowConfirmEndEmpty, isSubmittingEndEmpty,
    endEmptyError, setEndEmptyError, isSubmittingClose,
    showConfirmClose, setShowConfirmClose, handleCloseSession, handleEndEmptySession,
  };
}
