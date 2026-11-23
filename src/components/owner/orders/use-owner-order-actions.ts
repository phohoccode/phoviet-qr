import { useCallback, useRef, useState, type Dispatch, type SetStateAction, type RefObject } from 'react';
import type { OrderDetail } from '../../../../docs/contracts/types';
import { claimNextOrder, markOrderReady, completeOrder, confirmOwnerCashPayment, MenuApiError } from '@/features/owner/api-client';
import { cancelOwnerOrder, type CancelOwnerOrderInput } from './order-cancellation-types';

interface Input {
  selectedOrderId: string | null;
  selectedOrderIdRef: RefObject<string | null>;
  setSelectedOrderId: Dispatch<SetStateAction<string | null>>;
  setSelectedOrder: Dispatch<SetStateAction<OrderDetail | null>>;
  showToast: (type: 'success' | 'info' | 'error', message: string) => void;
  loadOrders: (isManual?: boolean) => Promise<void>;
}

/** Immutable FIFO/transition intent and owner feedback. The API owns eligibility. */
export function useOwnerOrderActions({
  selectedOrderId, selectedOrderIdRef, setSelectedOrderId, setSelectedOrder,
  showToast, loadOrders,
}: Input) {
  const [isClaiming, setIsClaiming] = useState<boolean>(false);
  const [isActionPending, setIsActionPending] = useState<boolean>(false);
  const [pendingActionType, setPendingActionType] = useState<'ready' | 'complete' | null>(null);
  const [pendingActionOrderId, setPendingActionOrderId] = useState<string | null>(null);

  const [takeawayVerifyingOrder, setTakeawayVerifyingOrder] = useState<OrderDetail | null>(null);
  const [cashConfirmingOrder, setCashConfirmingOrder] = useState<OrderDetail | null>(null);
  const [cancellingOrder, setCancellingOrder] = useState<OrderDetail | null>(null);

  // Stable UUID ref cho claim FIFO
  const claimRequestIdRef = useRef<string | null>(null);

  // F02: Immutable transition intent ref { action, orderId, expectedVersion, requestId, type }
  const pendingTransitionRef = useRef<{
    action: 'ready' | 'complete';
    orderId: string;
    expectedVersion: number;
    requestId: string;
    type?: 'dine_in' | 'takeaway';
  } | null>(null);

  const handleClaimNext = useCallback(async () => {
    if (isClaiming) return;

    setIsClaiming(true);

    if (!claimRequestIdRef.current) {
      claimRequestIdRef.current = crypto.randomUUID();
    }
    const targetRequestId = claimRequestIdRef.current;

    try {
      const claimedOrder = await claimNextOrder({ requestId: targetRequestId });

      // Thành công: hủy requestId chờ
      claimRequestIdRef.current = null;

      if (!claimedOrder) {
        // Queue trống: thông báo thân thiện
        showToast('info', 'Hiện chưa có đơn nào đang chờ làm trong hàng đợi.');
        await loadOrders(false);
        return;
      }

      // Đã nhận được đơn cũ nhất theo FIFO: tự động chọn đơn này
      setSelectedOrderId(claimedOrder.id);
      setSelectedOrder(claimedOrder);
      selectedOrderIdRef.current = claimedOrder.id;
      const ticketStr = claimedOrder.ticketNo
        ? `#${String(claimedOrder.ticketNo).padStart(3, '0')}`
        : `#${claimedOrder.id.slice(0, 6)}`;
      showToast('success', `Đã tiếp nhận đơn ${ticketStr} vào danh sách đang làm.`);

      // Refresh lại danh sách và đếm số lượng
      await loadOrders(false);
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        if (err.status === 409) {
          // Xung đột chuyển trạng thái: refetch lại
          claimRequestIdRef.current = null;
          showToast('error', 'Hàng đợi vừa được cập nhật bởi thao tác khác. Đang làm mới...');
          await loadOrders(false);
        } else if (err.status === 401 || err.status === 403) {
          claimRequestIdRef.current = null;
          showToast('error', 'Bạn không có quyền thực hiện tiếp nhận đơn hàng.');
        } else if (err.status >= 500) {
          // Lỗi 500: trạng thái không chắc chắn -> giữ nguyên claimRequestIdRef để retry an toàn
          showToast('error', 'Máy chủ gặp sự cố trong khi tiếp nhận. Bấm lại để kiểm tra.');
        } else {
          claimRequestIdRef.current = null;
          showToast('error', err.error.message || 'Không thể tiếp nhận đơn.');
        }
      } else {
        // Lỗi mạng: giữ requestId
        showToast('error', 'Mất kết nối mạng. Hãy bấm thử lại để tiếp tục.');
      }
    } finally {
      setIsClaiming(false);
    }
  }, [isClaiming, loadOrders, showToast, selectedOrderIdRef, setSelectedOrder, setSelectedOrderId]);

  // =========================================================================
  // THAO TÁC 2: ĐÁNH DẤU MÓN ĐÃ LÀM XONG (R09 POST /api/owner/orders/:id/ready)
  // F02: Ghi nhận immutable transition intent để tránh race condition khi poll/select
  // =========================================================================
  const handleMarkReady = useCallback(
    async (order: OrderDetail) => {
      if (isActionPending) return;

      let intent = pendingTransitionRef.current;
      if (intent) {
        if (intent.orderId !== order.id || intent.action !== 'ready') {
          showToast('error', 'Đang có thao tác chuyển trạng thái đơn hàng khác chưa hoàn tất.');
          return;
        }
      } else {
        intent = {
          action: 'ready',
          orderId: order.id,
          expectedVersion: order.version,
          requestId: crypto.randomUUID(),
        };
        pendingTransitionRef.current = intent;
      }

      setIsActionPending(true);
      setPendingActionType('ready');
      setPendingActionOrderId(order.id);

      try {
        const updatedOrder = await markOrderReady(intent.orderId, {
          requestId: intent.requestId,
          expectedVersion: intent.expectedVersion,
        });

        pendingTransitionRef.current = null;
        setSelectedOrder(updatedOrder);
        showToast('success', `Đơn #${updatedOrder.ticketNo || ''} đã sẵn sàng phục vụ.`);
        await loadOrders(false);
      } catch (err: unknown) {
        if (err instanceof MenuApiError) {
          if (err.status === 409) {
            pendingTransitionRef.current = null;
            if (err.error.code === 'PAYMENT_REVIEW_REQUIRED') {
              showToast('error', 'Đơn hàng đang cần đối soát thanh toán. Không thể chuyển sang sẵn sàng.');
            } else {
              showToast('error', 'Trạng thái đơn hàng đã được cập nhật ở nơi khác. Đang làm mới...');
            }
            await loadOrders(false);
          } else if (err.status >= 500) {
            showToast('error', 'Máy chủ gặp sự cố trong khi xử lý. Bấm lại để thử lại với đúng yêu cầu ban đầu.');
          } else {
            pendingTransitionRef.current = null;
            showToast('error', err.error.message || 'Không thể đánh dấu sẵn sàng.');
          }
        } else {
          showToast('error', 'Mất kết nối mạng. Hãy bấm thử lại để tiếp tục với đúng yêu cầu ban đầu.');
        }
      } finally {
        setIsActionPending(false);
        setPendingActionType(null);
        setPendingActionOrderId(null);
      }
    },
    [isActionPending, loadOrders, showToast, setSelectedOrder]
  );

  // =========================================================================
  // THAO TÁC 3: ĐÁNH DẤU ĐÃ PHỤC VỤ (R10 POST /api/owner/orders/:id/complete)
  // F02: Ghi nhận immutable transition intent để tránh race condition khi poll/select
  // =========================================================================
  const handleComplete = useCallback(
    async (order: OrderDetail) => {
      if (isActionPending) return;

      if (order.type !== 'dine_in') {
        setTakeawayVerifyingOrder(order);
        return;
      }

      let intent = pendingTransitionRef.current;
      if (intent) {
        if (intent.orderId !== order.id || intent.action !== 'complete') {
          showToast('error', 'Đang có thao tác chuyển trạng thái đơn hàng khác chưa hoàn tất.');
          return;
        }
      } else {
        intent = {
          action: 'complete',
          orderId: order.id,
          expectedVersion: order.version,
          requestId: crypto.randomUUID(),
          type: 'dine_in',
        };
        pendingTransitionRef.current = intent;
      }

      setIsActionPending(true);
      setPendingActionType('complete');
      setPendingActionOrderId(order.id);

      try {
        const updatedOrder = await completeOrder(intent.orderId, {
          requestId: intent.requestId,
          expectedVersion: intent.expectedVersion,
          type: 'dine_in',
        });

        pendingTransitionRef.current = null;
        setSelectedOrder(updatedOrder);
        showToast('success', `Đơn #${updatedOrder.ticketNo || ''} đã hoàn tất phục vụ.`);
        await loadOrders(false);
      } catch (err: unknown) {
        if (err instanceof MenuApiError) {
          if (err.status === 409) {
            pendingTransitionRef.current = null;
            if (err.error.code === 'PAYMENT_REVIEW_REQUIRED') {
              showToast('error', 'Đơn hàng đang cần đối soát thanh toán. Không thể giao món.');
            } else {
              showToast('error', 'Đơn hàng đã được hoàn thành ở nơi khác. Đang làm mới...');
            }
            await loadOrders(false);
          } else if (err.status >= 500) {
            showToast('error', 'Máy chủ gặp sự cố trong khi xử lý. Bấm lại để thử lại với đúng yêu cầu ban đầu.');
          } else {
            pendingTransitionRef.current = null;
            showToast('error', err.error.message || 'Không thể xác nhận hoàn thành đơn.');
          }
        } else {
          showToast('error', 'Mất kết nối mạng. Hãy bấm thử lại để tiếp tục với đúng yêu cầu ban đầu.');
        }
      } finally {
        setIsActionPending(false);
        setPendingActionType(null);
        setPendingActionOrderId(null);
      }
    },
    [isActionPending, loadOrders, showToast, setSelectedOrder]
  );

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

      if (selectedOrderId === order.id) {
        setSelectedOrder(updatedOrder);
      }
      const ticketStr = updatedOrder.ticketNo
        ? `#${String(updatedOrder.ticketNo).padStart(3, '0')}`
        : `#${updatedOrder.id.slice(0, 6)}`;
      showToast('success', `Đơn ${ticketStr} đã hoàn tất giao món.`);
      setTakeawayVerifyingOrder(null);
      await loadOrders(false);
    },
    [selectedOrderId, loadOrders, showToast, setSelectedOrder]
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

        if (selectedOrderId === order.id) {
          setSelectedOrder(updatedOrder);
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
              throw new Error('Giao dịch phát sinh thông tin cần đối soát (PAYMENT_REVIEW_REQUIRED). Không thể xác nhận tiền mặt.');
            }
            showToast('error', 'Trạng thái thanh toán của đơn đã thay đổi trên hệ thống. Đang làm mới...');
            await loadOrders(false);
            throw new Error(err.error.message || 'Đơn hàng đã được thanh toán hoặc cập nhật bởi thao tác khác.');
          } else if (err.status === 401 || err.status === 403) {
            showToast('error', 'Bạn không có quyền thực hiện xác nhận thanh toán tiền mặt.');
            throw new Error('Bạn không có quyền thực hiện xác nhận thanh toán tiền mặt.');
          } else if (err.status >= 500) {
            showToast('error', 'Máy chủ gặp sự cố trong khi xử lý. Bấm lại để thử lại với đúng mã yêu cầu.');
            throw new Error('Máy chủ gặp sự cố. Bấm lại để thử lại an toàn với cùng mã yêu cầu ban đầu.');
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
    [selectedOrderId, loadOrders, showToast, setSelectedOrder]
  );

  // =========================================================================
  // THAO TÁC 5: HỦY ĐƠN HÀNG TẠI BÀN (C01 POST /api/owner/orders/:id/cancel)
  // =========================================================================
  const handleOpenCancelOrder = useCallback((order: OrderDetail) => {
    setCancellingOrder(order);
  }, []);

  const handleConfirmCancelOrder = useCallback(
    async (order: OrderDetail, input: CancelOwnerOrderInput) => {
      try {
        const result = await cancelOwnerOrder(order.id, input);
        const ticketStr = order.ticketNo
          ? `#${String(order.ticketNo).padStart(3, '0')}`
          : `#${order.id.slice(0, 6).toUpperCase()}`;

        showToast('success', `Đã hủy đơn hàng ${ticketStr} thành công.`);
        setCancellingOrder(null);

        if (result?.order && selectedOrderId === order.id) {
          setSelectedOrder(result.order);
        }

        // Revalidate danh sách đơn và đếm số lượng qua P02 sync
        await loadOrders(false);
      } catch (err: unknown) {
        // Ném lỗi tiếp để DineInCancelOrderDialog hiển thị thông điệp chi tiết
        throw err;
      }
    },
    [selectedOrderId, loadOrders, showToast, setSelectedOrder]
  );

  return {
    isClaiming, isActionPending, pendingActionType, pendingActionOrderId, takeawayVerifyingOrder,
    setTakeawayVerifyingOrder, cashConfirmingOrder, setCashConfirmingOrder,
    cancellingOrder, setCancellingOrder,
    handleClaimNext, handleMarkReady, handleComplete,
    handleVerifyTakeawayPickup, handleConfirmTakeawayPickup,
    handleOpenCashConfirm, handleConfirmCashPayment,
    handleOpenCancelOrder, handleConfirmCancelOrder,
  };
}
