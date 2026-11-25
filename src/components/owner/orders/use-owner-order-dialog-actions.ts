import { useCallback, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { OrderDetail, OrderSummary } from '../../../../docs/contracts/types';
import { completeOrder, confirmOwnerCashPayment, getOwnerOrders, MenuApiError } from '@/features/owner/api-client';
import type { ToastVariant } from '@/components/ui/Toast';
import { cancelOwnerOrder, type CancelOwnerOrderInput } from './order-cancellation-types';

interface OwnerOrderDialogActionInput {
  selectedOrderIdRef: RefObject<string | null>;
  setSelectedOrder: Dispatch<SetStateAction<OrderDetail | null>>;
  showToast: (type: ToastVariant, message: string) => void;
  loadOrders: (isManual?: boolean) => Promise<void>;
}

export function useOwnerOrderDialogActions({
  selectedOrderIdRef,
  setSelectedOrder,
  showToast,
  loadOrders,
}: OwnerOrderDialogActionInput) {
  const [takeawayVerifyingOrder, setTakeawayVerifyingOrder] = useState<OrderDetail | null>(null);
  const [cashConfirmingOrder, setCashConfirmingOrder] = useState<OrderDetail | null>(null);
  const [cancellingOrder, setCancellingOrder] = useState<OrderDetail | null>(null);

  // Mở dialog xác minh mã nhận món mang đi
  const handleVerifyTakeawayPickup = useCallback((order: OrderDetail) => {
    setTakeawayVerifyingOrder(order);
  }, []);

  // Xác nhận giao món mang đi qua R10 (completeOrder với type: 'takeaway', pickupCode)
  const handleConfirmTakeawayPickup = useCallback(
    async (order: OrderDetail, pickupCode: string, requestId: string) => {
      const updatedOrder = await completeOrder(order.id, order.payment.kind === 'owner_cash' ? {
        requestId, expectedVersion: order.version, type: 'owner_cash',
      } : {
        requestId,
        expectedVersion: order.version,
        type: 'takeaway',
        pickupCode,
      });

      if (selectedOrderIdRef.current === order.id) {
        setSelectedOrder(updatedOrder);
      }
      const ticketStr = updatedOrder.ticketNo
        ? `#${String(updatedOrder.ticketNo).padStart(3, '0')}`
        : `#${updatedOrder.id.slice(0, 6)}`;
      showToast('success', `Đã giao đơn ${ticketStr}`);
      setTakeawayVerifyingOrder(null);
      await loadOrders(false);
    },
    [selectedOrderIdRef, loadOrders, showToast, setSelectedOrder]
  );

  // Mở dialog xác nhận đã nhận tiền mặt từ khách
  const handleOpenCashConfirm = useCallback((order: OrderDetail) => {
    setCashConfirmingOrder(order);
  }, []);

  // Xác nhận đã nhận tiền mặt cho đơn Mang đi
  const handleConfirmCashPayment = useCallback(
    async (order: OrderDetail, requestId: string) => {
      try {
        const updatedOrder = await confirmOwnerCashPayment(order.id, {
          requestId,
          receivedConfirmed: true,
        });

        if (selectedOrderIdRef.current === order.id) {
          setSelectedOrder(updatedOrder);
        }
        const ticketStr = updatedOrder.ticketNo
          ? `#${String(updatedOrder.ticketNo).padStart(3, '0')}`
          : `#${updatedOrder.id.slice(0, 6).toUpperCase()}`;
        showToast('success', `Đã thu tiền ${ticketStr}`);
        setCashConfirmingOrder(null);
        await loadOrders(false);
      } catch (err: unknown) {
        if (err instanceof MenuApiError) {
          if (err.status === 409) {
            if (err.error.code === 'PAYMENT_REVIEW_REQUIRED') {
              showToast('warning', 'Giao dịch cần đối soát');
              throw new Error('Giao dịch cần được kiểm tra lại. Không thể xác nhận tiền mặt lúc này.');
            }
            showToast('info', 'Trạng thái vừa thay đổi');
            await loadOrders(false);
            throw new Error(err.error.message || 'Đơn hàng đã được thanh toán hoặc cập nhật bởi thao tác khác.');
          } else if (err.status === 401 || err.status === 403) {
            showToast('error', 'Không có quyền');
            throw new Error('Bạn không có quyền thực hiện xác nhận thanh toán tiền mặt.');
          } else if (err.status >= 500) {
            showToast('error', 'Lỗi hệ thống');
            throw new Error('Hệ thống gặp sự cố. Bấm lại để thử lại.');
          } else {
            showToast('error', 'Lỗi xác nhận tiền');
            throw new Error(err.error.message || 'Không thể xác nhận tiền mặt.');
          }
        } else {
          showToast('error', 'Mất kết nối mạng');
          throw new Error('Mất kết nối mạng. Hãy bấm thử lại để tiếp tục.');
        }
      }
    },
    [selectedOrderIdRef, loadOrders, showToast, setSelectedOrder]
  );

  // =========================================================================
  // THAO TÁC 5: HỦY ĐƠN HÀNG TẠI BÀN (C01 POST /api/owner/orders/:id/cancel)
  // =========================================================================
  const handleOpenCancelOrder = useCallback(async (order: OrderSummary | OrderDetail) => {
    if ('payment' in order && Array.isArray(order.lines)) {
      setCancellingOrder(order);
      return;
    }
    if (order.type === 'dine_in' && Array.isArray(order.lines)) {
      const paymentBase = {
        kind: 'table_session' as const,
        tableSessionId: order.tableSessionId,
        intentId: null,
        intentStatus: null,
        amountVnd: order.totalVnd,
        currency: 'VND' as const,
        updatedAt: order.updatedAt,
        reconciliationRequired: false as const,
      };
      const synthesized: OrderDetail = {
        ...order,
        lines: order.lines,
        note: order.note ?? null,
        payment:
          order.paymentStatus === 'paid'
            ? { ...paymentBase, status: 'paid', statusLabel: 'Đã thanh toán' }
            : { ...paymentBase, status: 'unpaid', statusLabel: 'Chưa thanh toán' },
      };
      setCancellingOrder(synthesized);
      return;
    }
    try {
      const res = await getOwnerOrders({ orderId: order.id, limit: 1 });
      if (res.detail) {
        setCancellingOrder(res.detail);
      }
    } catch {
      showToast('error', 'Lỗi tải thông tin');
    }
  }, [showToast]);

  const handleConfirmCancelOrder = useCallback(
    async (order: OrderDetail, input: CancelOwnerOrderInput) => {
      const result = await cancelOwnerOrder(order.id, input);
      const ticketStr = order.ticketNo
        ? `#${String(order.ticketNo).padStart(3, '0')}`
        : `#${order.id.slice(0, 6).toUpperCase()}`;

      showToast('success', `Đã hủy đơn ${ticketStr}`);
      setCancellingOrder(null);

      if (result?.order && selectedOrderIdRef.current === order.id) {
        setSelectedOrder(result.order);
      }

      // Revalidate danh sách đơn và đếm số lượng qua P02 sync
      await loadOrders(false);
    },
    [selectedOrderIdRef, loadOrders, showToast, setSelectedOrder]
  );

  return {
    takeawayVerifyingOrder,
    setTakeawayVerifyingOrder,
    cashConfirmingOrder,
    setCashConfirmingOrder,
    cancellingOrder,
    setCancellingOrder,
    handleVerifyTakeawayPickup,
    handleConfirmTakeawayPickup,
    handleOpenCashConfirm,
    handleConfirmCashPayment,
    handleOpenCancelOrder,
    handleConfirmCancelOrder,
  };
}
