import { useCallback, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { OrderDetail } from '../../../../docs/contracts/types';
import { completeOrder, confirmOwnerCashPayment, MenuApiError } from '@/features/owner/api-client';
import { cancelOwnerOrder, type CancelOwnerOrderInput } from './order-cancellation-types';
import { soundManager } from '@/lib/audio/sound-manager';
import { soundDeduplicator } from '@/lib/audio/sound-deduplicator';

interface OwnerOrderDialogActionInput {
  selectedOrderIdRef: RefObject<string | null>;
  setSelectedOrder: Dispatch<SetStateAction<OrderDetail | null>>;
  showToast: (type: 'success' | 'info' | 'error', message: string) => void;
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
      showToast('success', `Đơn ${ticketStr} đã hoàn tất giao món.`);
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
        if (soundDeduplicator.checkAndMark(`payment-success:takeaway:${order.id}`)) {
          void soundManager.playPaymentSuccess('admin');
        }
        const ticketStr = updatedOrder.ticketNo
          ? `#${String(updatedOrder.ticketNo).padStart(3, '0')}`
          : `#${updatedOrder.id.slice(0, 6).toUpperCase()}`;
        showToast(
          'success',
          `Đã xác nhận thu đủ tiền mặt cho đơn ${ticketStr}. Đơn đã được chuyển vào hàng đợi.`
        );
        setCashConfirmingOrder(null);
        await loadOrders(false);
      } catch (err: unknown) {
        if (err instanceof MenuApiError) {
          if (err.status === 409) {
            if (err.error.code === 'PAYMENT_REVIEW_REQUIRED') {
              showToast('error', 'Giao dịch phát sinh thông tin cần đối soát. Vui lòng kiểm tra lại tài khoản.');
              throw new Error('Giao dịch cần được kiểm tra lại. Không thể xác nhận tiền mặt lúc này.');
            }
            showToast('error', 'Trạng thái thanh toán của đơn đã thay đổi trên hệ thống. Đang làm mới...');
            await loadOrders(false);
            throw new Error(err.error.message || 'Đơn hàng đã được thanh toán hoặc cập nhật bởi thao tác khác.');
          } else if (err.status === 401 || err.status === 403) {
            showToast('error', 'Bạn không có quyền thực hiện xác nhận thanh toán tiền mặt.');
            throw new Error('Bạn không có quyền thực hiện xác nhận thanh toán tiền mặt.');
          } else if (err.status >= 500) {
            showToast('error', 'Hệ thống gặp sự cố khi xử lý. Bấm lại để thử lại.');
            throw new Error('Hệ thống gặp sự cố. Bấm lại để thử lại.');
          } else {
            showToast('error', err.error.message || 'Không thể xác nhận tiền mặt.');
            throw new Error(err.error.message || 'Không thể xác nhận tiền mặt.');
          }
        } else {
          showToast('error', 'Mất kết nối mạng. Hãy bấm thử lại để tiếp tục với đúng yêu cầu ban đầu.');
          throw new Error('Mất kết nối mạng. Hãy bấm thử lại để tiếp tục.');
        }
      }
    },
    [selectedOrderIdRef, loadOrders, showToast, setSelectedOrder]
  );

  // =========================================================================
  // THAO TÁC 5: HỦY ĐƠN HÀNG TẠI BÀN (C01 POST /api/owner/orders/:id/cancel)
  // =========================================================================
  const handleOpenCancelOrder = useCallback((order: OrderDetail) => {
    setCancellingOrder(order);
  }, []);

  const handleConfirmCancelOrder = useCallback(
    async (order: OrderDetail, input: CancelOwnerOrderInput) => {
      const result = await cancelOwnerOrder(order.id, input);
      const ticketStr = order.ticketNo
        ? `#${String(order.ticketNo).padStart(3, '0')}`
        : `#${order.id.slice(0, 6).toUpperCase()}`;

      showToast('success', `Đã hủy đơn hàng ${ticketStr} thành công.`);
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
