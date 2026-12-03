import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { OwnerTableBillSettlementProps } from './billing-types';
import type { TableBillView, TablePaymentMethod } from '../../customer/bill/types';
import { MenuApiError } from '@/features/owner/api-client';
import { formatVndPrice } from '@/lib/format/currency';
import {
  getSettlementCautionReasons,
  type SettlementIntent,
} from './table-settlement-caution';

type Input = Pick<
  OwnerTableBillSettlementProps,
  | 'table'
  | 'onBeginCheckout'
  | 'onCancelCheckout'
  | 'onConfirmSettlement'
  | 'onCloseSession'
  | 'onTableSessionClosed'
  | 'onRefreshBill'
  | 'onNotify'
> & {
  localBill: TableBillView | null;
  setActionBill: Dispatch<SetStateAction<TableBillView | null>>;
  onLocalBillMutation?: (bill: TableBillView) => void;
  handleAnimatedClose?: () => void;
  onSettledSuccess?: (settledBill: TableBillView, paymentMethod: TablePaymentMethod) => void;
};

/** Client confirmation and idempotent command intent; billing authority stays server-side. */
export function useTableCheckoutActions({
  table,
  localBill,
  setActionBill,
  onBeginCheckout,
  onCancelCheckout,
  onConfirmSettlement,
  onCloseSession,
  onTableSessionClosed,
  onRefreshBill,
  onNotify,
  onLocalBillMutation,
  handleAnimatedClose,
  onSettledSuccess,
}: Input) {
  const session = table.session;
  const [selectedMethod, setSelectedMethod] = useState<TablePaymentMethod>('cash');
  const [settlementIntent, setSettlementIntent] = useState<SettlementIntent>('confirm_and_release');
  const [showConfirmSettlement, setShowConfirmSettlement] = useState(false);
  const [isAcknowledged, setIsAcknowledged] = useState(false);
  const [isSubmittingCheckout, setIsSubmittingCheckout] = useState(false);
  const [isSubmittingCancel, setIsSubmittingCancel] = useState(false);
  const [isSubmittingSettle, setIsSubmittingSettle] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [checkoutEntryBill, setCheckoutEntryBill] = useState<{
    sessionId: string;
    billVersion: string;
  } | null>(null);

  const beginRequestIdRef = useRef<string | null>(null);
  const cancelRequestIdRef = useRef<string | null>(null);
  const settlePendingCommandRef = useRef<{
    requestId: string;
    paymentMethod: TablePaymentMethod;
    version: number;
    billVersion: string;
  } | null>(null);
  const closePendingCommandRef = useRef<{
    requestId: string;
    sessionId: string;
    version: number;
  } | null>(null);

  useEffect(() => {
    beginRequestIdRef.current = null;
    cancelRequestIdRef.current = null;
    settlePendingCommandRef.current = null;
    closePendingCommandRef.current = null;
  }, [session?.id]);

  // Ghi nhận billVersion tại thời điểm bước vào trạng thái checkout_pending để phát hiện thay đổi sau chốt.
  if (
    localBill &&
    localBill.session.status === 'checkout_pending' &&
    localBill.session.paymentStatus !== 'paid' &&
    checkoutEntryBill?.sessionId !== localBill.session.id
  ) {
    setCheckoutEntryBill({
      sessionId: localBill.session.id,
      billVersion: String(localBill.billVersion ?? ''),
    });
  } else if (
    checkoutEntryBill &&
    (!localBill ||
      localBill.session.id !== checkoutEntryBill.sessionId ||
      localBill.session.status !== 'checkout_pending')
  ) {
    setCheckoutEntryBill(null);
  }

  const checkoutEntryBillVersion =
    localBill && checkoutEntryBill?.sessionId === localBill.session.id
      ? checkoutEntryBill.billVersion
      : null;

  const cautionReasons = getSettlementCautionReasons(localBill, {
    checkoutBillVersion: checkoutEntryBillVersion,
  });
  const requiresCautionModal = cautionReasons.length > 0;

  const handleBeginCheckout = async () => {
    if (!session || isSubmittingCheckout) return;
    setIsSubmittingCheckout(true);
    setActionError(null);
    if (!beginRequestIdRef.current) beginRequestIdRef.current = crypto.randomUUID();
    const requestId = beginRequestIdRef.current;
    try {
      const version = localBill?.session.version ?? session.version;
      const billVersion = String(localBill?.billVersion ?? '');
      if (!onBeginCheckout) {
        throw new Error('Thao tác chưa khả dụng lúc này. Vui lòng thử lại.');
      }
      const res = await onBeginCheckout(session.id, version, billVersion, requestId);
      if (res) {
        onLocalBillMutation?.(res);
        setActionBill(res);
        setCheckoutEntryBill({
          sessionId: res.session.id,
          billVersion: String(res.billVersion ?? ''),
        });
        beginRequestIdRef.current = null;
      } else {
        await onRefreshBill?.();
      }
      await onRefreshBill?.();
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        if (err.error.code === 'BILL_CHANGED' || err.status === 409) {
          beginRequestIdRef.current = null;
          setActionError('Hóa đơn đã thay đổi từ lượt gọi món mới. Dữ liệu đang được tải lại.');
          await onRefreshBill?.();
        } else {
          setActionError(err.error.message || 'Không thể bắt đầu chốt hóa đơn. Vui lòng thử lại.');
        }
      } else {
        setActionError(
          err instanceof Error ? err.message : 'Không thể bắt đầu chốt hóa đơn. Vui lòng thử lại.',
        );
      }
    } finally {
      setIsSubmittingCheckout(false);
    }
  };

  // 2. Hành động Hủy Chốt / Mở lại gọi món (cancel_checkout)
  const handleCancelCheckout = async () => {
    if (!session || isSubmittingCancel) return;
    setIsSubmittingCancel(true);
    setActionError(null);
    if (!cancelRequestIdRef.current) cancelRequestIdRef.current = crypto.randomUUID();
    const requestId = cancelRequestIdRef.current;
    try {
      const version = localBill?.session.version ?? session.version;
      if (!onCancelCheckout) {
        throw new Error('Thao tác chưa khả dụng lúc này. Vui lòng thử lại.');
      }
      const res = await onCancelCheckout(session.id, version, requestId);
      if (res) {
        onLocalBillMutation?.(res);
        setActionBill(res);
        setCheckoutEntryBill(null);
        cancelRequestIdRef.current = null;
      } else {
        await onRefreshBill?.();
      }
      await onRefreshBill?.();
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        cancelRequestIdRef.current = null;
        setActionError(err.error.message || 'Không thể mở lại gọi món. Vui lòng thử lại.');
      } else {
        setActionError(
          err instanceof Error ? err.message : 'Không thể mở lại gọi món. Vui lòng thử lại.',
        );
      }
    } finally {
      setIsSubmittingCancel(false);
    }
  };

  // 3. Hành động Xác Nhận Đã Thu Tiền (confirm_received) + Giải phóng bàn nếu chọn mặc định
  const executeSettlement = async (
    intent: SettlementIntent,
    options?: { skipAckCheck?: boolean },
  ) => {
    if (!session || isSubmittingSettle) return;
    if (!options?.skipAckCheck && !isAcknowledged) return;

    setIsSubmittingSettle(true);
    setActionError(null);

    const version = localBill?.session.version ?? session.version;
    const billVersion = String(localBill?.billVersion ?? '');

    let requestId: string;
    if (
      settlePendingCommandRef.current &&
      settlePendingCommandRef.current.paymentMethod === selectedMethod &&
      settlePendingCommandRef.current.version === version &&
      settlePendingCommandRef.current.billVersion === billVersion
    ) {
      requestId = settlePendingCommandRef.current.requestId;
    } else {
      requestId = crypto.randomUUID();
      settlePendingCommandRef.current = {
        requestId,
        paymentMethod: selectedMethod,
        version,
        billVersion,
      };
    }

    let settledBill: TableBillView | null = null;
    try {
      if (!onConfirmSettlement) {
        throw new Error('Thao tác chưa khả dụng lúc này. Vui lòng thử lại.');
      }
      const res = await onConfirmSettlement(
        session.id,
        version,
        selectedMethod,
        billVersion,
        requestId,
      );
      if (!res) {
        // Tuyệt đối không tự suy diễn paid nếu server không trả về kết quả; bắt buộc gọi refresh từ server
        await onRefreshBill?.();
        return;
      }

      settledBill = res;
      onLocalBillMutation?.(res);
      setActionBill(res);
      settlePendingCommandRef.current = null;
      setShowConfirmSettlement(false);
      setIsAcknowledged(false);
      onSettledSuccess?.(res, selectedMethod);

      if (intent === 'confirm_only' || !onCloseSession) {
        if (intent === 'confirm_only') {
          onNotify?.(
            'success',
            `Đã thu ${formatVndPrice(res.totalVnd)}`,
            `${table.label} vẫn đang được giữ cho khách.`,
          );
        }
        await onRefreshBill?.();
        return;
      }

      // Gộp bước giải phóng bàn (close) ngay sau khi thu tiền thành công
      let closeRequestId: string;
      if (
        closePendingCommandRef.current &&
        closePendingCommandRef.current.sessionId === session.id &&
        closePendingCommandRef.current.version === res.session.version
      ) {
        closeRequestId = closePendingCommandRef.current.requestId;
      } else {
        closeRequestId = crypto.randomUUID();
        closePendingCommandRef.current = {
          requestId: closeRequestId,
          sessionId: session.id,
          version: res.session.version,
        };
      }

      try {
        const closedRes = await onCloseSession(
          session.id,
          res.session.version,
          closeRequestId,
        );
        closePendingCommandRef.current = null;
        if (closedRes) {
          onLocalBillMutation?.(closedRes);
          setActionBill(closedRes);
        }
        onTableSessionClosed?.(table.id);
        onNotify?.(
          'success',
          `Đã thu ${formatVndPrice(res.totalVnd)} & giải phóng ${table.label}`,
        );
        await onRefreshBill?.();
        handleAnimatedClose?.();
      } catch (closeErr: unknown) {
        // Tiền đã thu thành công — giữ UI ở trạng thái Đã thanh toán · Chờ giải phóng để bấm thử lại an toàn
        const closeMessage =
          closeErr instanceof MenuApiError
            ? closeErr.error.message
            : closeErr instanceof Error
              ? closeErr.message
              : 'Vui lòng thử lại.';
        setActionError(
          `Đã thu ${formatVndPrice(res.totalVnd)}, nhưng chưa thể giải phóng bàn: ${closeMessage} Hãy bấm "Hoàn tất & Giải phóng bàn".`,
        );
        await onRefreshBill?.();
      }
    } catch (err: unknown) {
      if (settledBill) return;
      if (err instanceof MenuApiError) {
        if (err.error.code === 'SESSION_ORDERS_OUTSTANDING') {
          settlePendingCommandRef.current = null;
          setShowConfirmSettlement(false);
          setActionError('Còn món đang làm chưa hoàn tất phục vụ. Vui lòng kiểm tra lại trước khi chốt tiền.');
          await onRefreshBill?.();
        } else if (err.error.code === 'BILL_CHANGED' || err.status === 409) {
          settlePendingCommandRef.current = null;
          setShowConfirmSettlement(false);
          setIsAcknowledged(false);
          setActionError('Hóa đơn đã thay đổi từ lượt gọi món mới hoặc phiên bàn đã được chốt. Vui lòng tải lại.');
          await onRefreshBill?.();
        } else if (err.status === 400 && err.error.code === 'INVALID_STATE_TRANSITION') {
          settlePendingCommandRef.current = null;
          setShowConfirmSettlement(false);
          setActionError('Trạng thái phiên bàn không hợp lệ để chốt thanh toán. Vui lòng tải lại.');
          await onRefreshBill?.();
        } else {
          setActionError(err.error.message || 'Không thể xác nhận thanh toán. Vui lòng thử lại.');
        }
      } else {
        try {
          await onRefreshBill?.();
        } catch {
          // im lặng nếu mất mạng
        }
        setActionError('Chưa xác định kết quả thu tiền do kết nối mạng. Vui lòng kiểm tra lại hóa đơn hoặc thử lại.');
      }
    } finally {
      setIsSubmittingSettle(false);
    }
  };

  const handleRequestConfirm = (intent: SettlementIntent): Promise<void> => {
    if (!session || isSubmittingSettle) return Promise.resolve();
    if (!localBill) {
      setActionError('Đang tải dữ liệu hóa đơn. Vui lòng thử lại sau giây lát.');
      void onRefreshBill?.();
      return Promise.resolve();
    }
    setSettlementIntent(intent);
    if (requiresCautionModal) {
      setIsAcknowledged(false);
      setShowConfirmSettlement(true);
      return Promise.resolve();
    }
    return executeSettlement(intent, { skipAckCheck: true });
  };

  const handleConfirmSettlement = () => executeSettlement(settlementIntent, { skipAckCheck: false });

  return {
    selectedMethod,
    setSelectedMethod,
    settlementIntent,
    setSettlementIntent,
    cautionReasons,
    requiresCautionModal,
    showConfirmSettlement,
    setShowConfirmSettlement,
    isAcknowledged,
    setIsAcknowledged,
    isSubmittingCheckout,
    isSubmittingCancel,
    isSubmittingSettle,
    actionError,
    setActionError,
    handleBeginCheckout,
    handleCancelCheckout,
    handleRequestConfirm,
    handleConfirmSettlement,
  };
}
