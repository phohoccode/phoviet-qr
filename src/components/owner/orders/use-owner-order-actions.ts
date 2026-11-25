import { useCallback, useRef, useState, type Dispatch, type SetStateAction, type RefObject } from 'react';
import type { KitchenStation, OrderDetail, OrderSummary } from '../../../../docs/contracts/types';
import { claimNextOrder, markOrderReady, completeOrder, serveOrderItems, MenuApiError } from '@/features/owner/api-client';
import type { ToastVariant } from '@/components/ui/Toast';
import { useOwnerOrderDialogActions } from './use-owner-order-dialog-actions';

interface Input {
  selectedOrderId: string | null;
  selectedOrderIdRef: RefObject<string | null>;
  setSelectedOrderId: Dispatch<SetStateAction<string | null>>;
  setSelectedOrder: Dispatch<SetStateAction<OrderDetail | null>>;
  showToast: (type: ToastVariant, message: string) => void;
  loadOrders: (isManual?: boolean) => Promise<void>;
}

/** Immutable FIFO/transition intent and owner feedback. The API owns eligibility. */
export function useOwnerOrderActions({
  selectedOrderIdRef, setSelectedOrderId, setSelectedOrder,
  showToast, loadOrders,
}: Input) {
  const [isClaiming, setIsClaiming] = useState<boolean>(false);
  const [isActionPending, setIsActionPending] = useState<boolean>(false);
  const [pendingActionType, setPendingActionType] = useState<'ready' | 'complete' | 'serve_items' | null>(null);
  const [pendingActionOrderId, setPendingActionOrderId] = useState<string | null>(null);

  const dialogActions = useOwnerOrderDialogActions({
    selectedOrderIdRef,
    setSelectedOrder,
    showToast,
    loadOrders,
  });

  // Stable UUID ref cho claim FIFO (dành cho đơn cũ còn ở trạng thái Chờ xác nhận)
  const claimRequestIdRef = useRef<string | null>(null);

  // Immutable transition intent ref
  const pendingTransitionRef = useRef<{
    action: 'ready' | 'complete' | 'serve_items';
    orderId: string;
    expectedVersion: number;
    requestId: string;
    type?: 'dine_in' | 'owner_cash' | 'takeaway';
    targetKey?: string;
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

      claimRequestIdRef.current = null;

      if (!claimedOrder) {
        showToast('info', 'Không có đơn chờ');
        await loadOrders(false);
        return;
      }

      setSelectedOrderId(claimedOrder.id);
      setSelectedOrder(claimedOrder);
      selectedOrderIdRef.current = claimedOrder.id;
      const ticketStr = claimedOrder.ticketNo
        ? `#${String(claimedOrder.ticketNo).padStart(3, '0')}`
        : `#${claimedOrder.id.slice(0, 6)}`;
      showToast('success', `Đã nhận đơn ${ticketStr}`);

      await loadOrders(false);
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        if (err.status === 409) {
          claimRequestIdRef.current = null;
          showToast('warning', 'Hàng đợi vừa đổi');
          await loadOrders(false);
        } else if (err.status === 401 || err.status === 403) {
          claimRequestIdRef.current = null;
          showToast('error', 'Không có quyền');
        } else if (err.status >= 500) {
          showToast('error', 'Lỗi hệ thống');
        } else {
          claimRequestIdRef.current = null;
          showToast('error', 'Không thể nhận đơn');
        }
      } else {
        showToast('error', 'Mất kết nối mạng');
      }
    } finally {
      setIsClaiming(false);
    }
  }, [isClaiming, loadOrders, showToast, selectedOrderIdRef, setSelectedOrder, setSelectedOrderId]);

  const handleMarkReady = useCallback(
    async (order: OrderDetail) => {
      if (isActionPending) return;

      let intent = pendingTransitionRef.current;
      if (intent) {
        if (intent.orderId !== order.id || intent.action !== 'ready') {
          showToast('warning', 'Đang xử lý đơn khác');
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
        if (selectedOrderIdRef.current === order.id) {
          setSelectedOrder(updatedOrder);
        }
        const ticketStr = updatedOrder.ticketNo
          ? `#${String(updatedOrder.ticketNo).padStart(3, '0')}`
          : '';
        showToast('success', ticketStr ? `Đơn ${ticketStr} sẵn sàng` : 'Đơn đã sẵn sàng');
        await loadOrders(false);
      } catch (err: unknown) {
        if (err instanceof MenuApiError) {
          if (err.status === 409) {
            pendingTransitionRef.current = null;
            if (err.error.code === 'PAYMENT_REVIEW_REQUIRED') {
              showToast('warning', 'Đơn cần đối soát');
            } else {
              showToast('info', 'Đơn vừa cập nhật');
            }
            await loadOrders(false);
          } else if (err.status >= 500) {
            showToast('error', 'Lỗi hệ thống');
          } else {
            pendingTransitionRef.current = null;
            showToast('error', 'Không thể cập nhật');
          }
        } else {
          showToast('error', 'Mất kết nối mạng');
        }
      } finally {
        setIsActionPending(false);
        setPendingActionType(null);
        setPendingActionOrderId(null);
      }
    },
    [isActionPending, loadOrders, selectedOrderIdRef, showToast, setSelectedOrder]
  );

  // =========================================================================
  // HOÀN TẤT / GIAO ĐƠN 1 CHẠM (Tại bàn & Mang đi)
  // =========================================================================
  const handleComplete = useCallback(
    async (order: OrderSummary | OrderDetail) => {
      if (isActionPending) return;

      const completeType: 'dine_in' | 'owner_cash' | 'takeaway' =
        order.type === 'dine_in'
          ? 'dine_in'
          : 'payment' in order && order.payment.kind === 'owner_cash'
            ? 'owner_cash'
            : 'takeaway';

      let intent = pendingTransitionRef.current;
      if (intent) {
        if (intent.orderId !== order.id || intent.action !== 'complete') {
          showToast('warning', 'Đang xử lý đơn khác');
          return;
        }
      } else {
        intent = {
          action: 'complete',
          orderId: order.id,
          expectedVersion: order.version,
          requestId: crypto.randomUUID(),
          type: completeType,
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
          type: intent.type ?? completeType,
        });

        pendingTransitionRef.current = null;
        if (selectedOrderIdRef.current === order.id) {
          setSelectedOrder(updatedOrder);
        }
        const ticketStr = updatedOrder.ticketNo
          ? `#${String(updatedOrder.ticketNo).padStart(3, '0')}`
          : `#${updatedOrder.id.slice(0, 6)}`;
        showToast(
          'success',
          order.type === 'dine_in' ? `Đã lên món ${ticketStr}` : `Đã giao đơn ${ticketStr}`,
        );
        await loadOrders(false);
      } catch (err: unknown) {
        if (err instanceof MenuApiError) {
          if (err.status === 409 || err.status === 400) {
            pendingTransitionRef.current = null;
            showToast('info', 'Đơn vừa cập nhật');
            await loadOrders(false);
          } else if (err.status >= 500) {
            showToast('error', 'Lỗi hệ thống');
          } else {
            pendingTransitionRef.current = null;
            showToast('error', 'Chưa thể hoàn tất');
          }
        } else {
          showToast('error', 'Mất kết nối mạng');
        }
      } finally {
        setIsActionPending(false);
        setPendingActionType(null);
        setPendingActionOrderId(null);
      }
    },
    [isActionPending, loadOrders, selectedOrderIdRef, showToast, setSelectedOrder]
  );

  // =========================================================================
  // ĐÁNH DẤU ĐÃ LÊN THEO TỪNG MÓN HOẶC NHÓM DANH MỤC ("Đồ ăn" vs "Đồ uống (Dì 2)")
  // =========================================================================
  const handleServeItems = useCallback(
    async (
      order: OrderSummary | OrderDetail,
      target: { itemIds?: string[]; station?: KitchenStation }
    ) => {
      if (isActionPending || order.type !== 'dine_in') return;

      const targetKey = target.station
        ? `station:${target.station}`
        : `items:${(target.itemIds ?? []).join(',')}`;

      let intent = pendingTransitionRef.current;
      if (intent) {
        if (intent.orderId !== order.id || intent.action !== 'serve_items' || intent.targetKey !== targetKey) {
          showToast('warning', 'Đang xử lý món khác');
          return;
        }
      } else {
        intent = {
          action: 'serve_items',
          orderId: order.id,
          expectedVersion: order.version,
          requestId: crypto.randomUUID(),
          targetKey,
        };
        pendingTransitionRef.current = intent;
      }

      setIsActionPending(true);
      setPendingActionType('serve_items');
      setPendingActionOrderId(order.id);

      try {
        const updatedOrder = await serveOrderItems(intent.orderId, {
          requestId: intent.requestId,
          expectedVersion: intent.expectedVersion,
          ...(target.itemIds ? { itemIds: target.itemIds } : {}),
          ...(target.station ? { station: target.station } : {}),
        });

        pendingTransitionRef.current = null;
        if (selectedOrderIdRef.current === order.id) {
          setSelectedOrder(updatedOrder);
        }
        const ticketStr = updatedOrder.ticketNo
          ? `#${String(updatedOrder.ticketNo).padStart(3, '0')}`
          : `#${updatedOrder.id.slice(0, 6)}`;

        if (updatedOrder.status === 'completed') {
          showToast('success', `Đã lên đủ ${ticketStr}`);
        } else if (target.station) {
          showToast(
            'success',
            target.station === 'drink' ? 'Đã lên Quầy nước' : 'Đã lên Bếp phở',
          );
        } else {
          showToast('success', 'Đã lên món');
        }

        await loadOrders(false);
      } catch (err: unknown) {
        if (err instanceof MenuApiError) {
          if (err.status === 409 || err.status === 400) {
            pendingTransitionRef.current = null;
            showToast('info', 'Món vừa cập nhật');
            await loadOrders(false);
          } else if (err.status >= 500) {
            showToast('error', 'Lỗi hệ thống');
          } else {
            pendingTransitionRef.current = null;
            showToast('error', 'Lỗi cập nhật món');
          }
        } else {
          showToast('error', 'Mất kết nối mạng');
        }
      } finally {
        setIsActionPending(false);
        setPendingActionType(null);
        setPendingActionOrderId(null);
      }
    },
    [isActionPending, loadOrders, selectedOrderIdRef, showToast, setSelectedOrder]
  );

  return {
    isClaiming,
    isActionPending,
    pendingActionType,
    pendingActionOrderId,
    handleClaimNext,
    handleMarkReady,
    handleComplete,
    handleServeItems,
    ...dialogActions,
  };
}
