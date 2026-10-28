import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { OwnerTableBillSettlementProps } from './billing-types';
import type { TableBillView, TablePaymentMethod } from '../../customer/bill/types';
import { MenuApiError } from '@/features/owner/api-client';

type Input = Pick<OwnerTableBillSettlementProps,
  'table' | 'onBeginCheckout' | 'onCancelCheckout' | 'onConfirmSettlement' | 'onRefreshBill'
> & {
  localBill: TableBillView | null;
  setActionBill: Dispatch<SetStateAction<TableBillView | null>>;
};

/** Client confirmation and idempotent command intent; billing authority stays server-side. */
export function useTableCheckoutActions({
  table, localBill, setActionBill, onBeginCheckout, onCancelCheckout,
  onConfirmSettlement, onRefreshBill,
}: Input) {
  const session = table.session;
  const [selectedMethod, setSelectedMethod] = useState<TablePaymentMethod>('cash');
  const [showConfirmSettlement, setShowConfirmSettlement] = useState(false);
  const [isAcknowledged, setIsAcknowledged] = useState(false);
  const [isSubmittingCheckout, setIsSubmittingCheckout] = useState(false);
  const [isSubmittingCancel, setIsSubmittingCancel] = useState(false);
  const [isSubmittingSettle, setIsSubmittingSettle] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const beginRequestIdRef = useRef<string | null>(null);
  const cancelRequestIdRef = useRef<string | null>(null);
  const settlePendingCommandRef = useRef<{
    requestId: string;
    paymentMethod: TablePaymentMethod;
    version: number;
    billVersion: string;
  } | null>(null);

  useEffect(() => {
    beginRequestIdRef.current = null;
    cancelRequestIdRef.current = null;
    settlePendingCommandRef.current = null;
  }, [session?.id]);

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
        throw new Error('Chưa cấu hình hàm bắt đầu chốt hóa đơn.');
      }
      const res = await onBeginCheckout(session.id, version, billVersion, requestId);
      if (res) {
        setActionBill(res);
        beginRequestIdRef.current = null;
      } else {
        await onRefreshBill?.();
      }
      await onRefreshBill?.();
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        if (err.error.code === 'BILL_CHANGED' || err.status === 409) {
          beginRequestIdRef.current = null;
          setActionError('Hóa đơn đã thay đổi từ lượt gọi món mới. Vui lòng tải lại hóa đơn.');
          await onRefreshBill?.();
        } else {
          setActionError(err.error.message || 'Không thể bắt đầu chốt hóa đơn. Vui lòng thử lại.');
        }
      } else {
        setActionError(
          err instanceof Error ? err.message : 'Không thể bắt đầu chốt hóa đơn. Vui lòng thử lại.'
        );
      }
    } finally {
      setIsSubmittingCheckout(false);
    }
  };

  // 2. Hành động Hủy Chốt Hóa Đơn (cancel_checkout)
  const handleCancelCheckout = async () => {
    if (!session || isSubmittingCancel) return;
    setIsSubmittingCancel(true);
    setActionError(null);
    if (!cancelRequestIdRef.current) cancelRequestIdRef.current = crypto.randomUUID();
    const requestId = cancelRequestIdRef.current;
    try {
      const version = localBill?.session.version ?? session.version;
      if (!onCancelCheckout) {
        throw new Error('Chưa cấu hình hàm hủy chốt hóa đơn.');
      }
      const res = await onCancelCheckout(session.id, version, requestId);
      if (res) {
        setActionBill(res);
        cancelRequestIdRef.current = null;
      } else {
        await onRefreshBill?.();
      }
      await onRefreshBill?.();
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        cancelRequestIdRef.current = null;
        setActionError(err.error.message || 'Không thể hủy chốt hóa đơn. Vui lòng thử lại.');
      } else {
        setActionError(
          err instanceof Error ? err.message : 'Không thể hủy chốt hóa đơn. Vui lòng thử lại.'
        );
      }
    } finally {
      setIsSubmittingCancel(false);
    }
  };

  // 3. Hành động Xác Nhận Đã Thu Tiền (confirm_received)
  const handleConfirmSettlement = async () => {
    if (!session || isSubmittingSettle || !isAcknowledged) return;
    setIsSubmittingSettle(true);
    setActionError(null);

    const version = localBill?.session.version ?? session.version;
    const billVersion = String(localBill?.billVersion ?? '');

    // Kiểm tra xem có lệnh pending trùng khớp hoàn toàn payload hay không
    let requestId: string;
    if (
      settlePendingCommandRef.current &&
      settlePendingCommandRef.current.paymentMethod === selectedMethod &&
      settlePendingCommandRef.current.version === version &&
      settlePendingCommandRef.current.billVersion === billVersion
    ) {
      // Tái sử dụng cùng requestId khi thử lại cùng payload
      requestId = settlePendingCommandRef.current.requestId;
    } else {
      // Lần đầu hoặc payload thay đổi (đổi phương thức thanh toán / version thay đổi):
      // Bắt buộc cấp requestId mới để tránh DUPLICATE_REQUEST_CONFLICT trên server
      requestId = crypto.randomUUID();
      settlePendingCommandRef.current = {
        requestId,
        paymentMethod: selectedMethod,
        version,
        billVersion,
      };
    }

    try {
      if (!onConfirmSettlement) {
        throw new Error('Chưa cấu hình hàm xác nhận thanh toán.');
      }
      const res = await onConfirmSettlement(session.id, version, selectedMethod, billVersion, requestId);
      if (res) {
        setActionBill(res);
        settlePendingCommandRef.current = null;
        setShowConfirmSettlement(false);
        setIsAcknowledged(false);
        // I02: paid alone does NOT release the table. Owner must explicitly close the session.
        await onRefreshBill?.();
      } else {
        // Tuyệt đối không tự suy diễn paid nếu server không trả về kết quả; bắt buộc gọi refresh từ server
        await onRefreshBill?.();
      }
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        // 1. Phân loại SESSION_ORDERS_OUTSTANDING trước các lỗi 409 khác
        if (err.error.code === 'SESSION_ORDERS_OUTSTANDING') {
          settlePendingCommandRef.current = null;
          setActionError('Còn món đang làm chưa hoàn tất phục vụ. Vui lòng kiểm tra lại trước khi chốt tiền.');
          await onRefreshBill?.();
        } else if (err.error.code === 'BILL_CHANGED' || err.status === 409) {
          settlePendingCommandRef.current = null;
          setActionError('Hóa đơn đã thay đổi từ lượt gọi món mới hoặc phiên bàn đã được chốt. Vui lòng tải lại.');
          await onRefreshBill?.();
        } else if (err.status === 400 && err.error.code === 'INVALID_STATE_TRANSITION') {
          settlePendingCommandRef.current = null;
          setActionError('Trạng thái phiên bàn không hợp lệ để chốt thanh toán. Vui lòng tải lại.');
          await onRefreshBill?.();
        } else {
          setActionError(err.error.message || 'Không thể xác nhận thanh toán. Vui lòng thử lại.');
        }
      } else {
        // Lỗi timeout / mất mạng: Giữ nguyên settlePendingCommandRef để retry an toàn (UI-02),
        // đồng thời thử tải lại bill xem lệnh đã được ghi nhận trên server chưa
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

  return {
    selectedMethod, setSelectedMethod, showConfirmSettlement, setShowConfirmSettlement,
    isAcknowledged, setIsAcknowledged, isSubmittingCheckout, isSubmittingCancel,
    isSubmittingSettle, actionError, setActionError, handleBeginCheckout,
    handleCancelCheckout, handleConfirmSettlement,
  };
}
