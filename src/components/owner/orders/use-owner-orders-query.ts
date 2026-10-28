import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { OwnerOrdersQuery, OwnerOrdersView as ApiOwnerOrdersView, OrderSummary, OrderDetail } from '../../../../docs/contracts/types';
import { getOwnerOrders, MenuApiError } from '@/features/owner/api-client';
import { useAuthorizedSnapshot } from '@/features/realtime/use-authorized-snapshot';
import type { QueueViewType, OrderTypeFilter, OrderStatusFilter } from './OrderFilters';

interface Input {
  initialOrders: OrderDetail[];
  setIsMobileSheetOpen: Dispatch<SetStateAction<boolean>>;
  showToast: (type: 'success' | 'info' | 'error', message: string) => void;
}

/** Filtered authoritative queue snapshots, guarded selection reads and pagination. */
export function useOwnerOrdersQuery({ initialOrders, setIsMobileSheetOpen, showToast }: Input) {
  const [view, setView] = useState<QueueViewType>('queue');
  const [typeFilter, setTypeFilter] = useState<OrderTypeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>('all');

  // 2. Trạng thái dữ liệu đơn hàng
  const [orders, setOrders] = useState<OrderSummary[]>(initialOrders);
  const [counts, setCounts] = useState<{
    accepted: number;
    preparing: number;
    ready: number;
    paymentException: number;
  }>({
    accepted: initialOrders.filter((o) => o.status === 'accepted').length,
    preparing: initialOrders.filter((o) => o.status === 'preparing').length,
    ready: initialOrders.filter((o) => o.status === 'ready').length,
    paymentException: 0,
  });

  // 3. Đơn hàng đang được chọn xem chi tiết
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(
    initialOrders[0]?.id || null
  );
  const [selectedOrder, setSelectedOrder] = useState<OrderDetail | null>(
    initialOrders[0] || null
  );
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);

  // 4. Trạng thái loading / lỗi / polling / pagination (F05)
  const [isLoading, setIsLoading] = useState<boolean>(initialOrders.length === 0);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);

  const fetchGenerationRef = useRef<number>(0);
  const detailGenerationRef = useRef<number>(0);
  const auxiliaryRequests = useRef(new Set<AbortController>());
  const cancelAuxiliary = useCallback(() => {
    fetchGenerationRef.current++; detailGenerationRef.current++;
    for (const request of auxiliaryRequests.current) request.abort();
    auxiliaryRequests.current.clear();
  }, []);
  useEffect(() => cancelAuxiliary, [view, typeFilter, statusFilter, cancelAuxiliary]);
  const getAuxiliaryOrders = useCallback(async (query: OwnerOrdersQuery) => {
    const request = new AbortController(); auxiliaryRequests.current.add(request);
    try { return await getOwnerOrders(query, request.signal); }
    finally { auxiliaryRequests.current.delete(request); }
  }, []);

  const selectedOrderIdRef = useRef<string | null>(selectedOrderId);
  useEffect(() => {
    selectedOrderIdRef.current = selectedOrderId;
  }, [selectedOrderId]);

  // Xử lý chuyển đổi giữa các tab Hàng đợi / Lịch sử / Thanh toán
  const handleViewChange = useCallback((newView: QueueViewType) => {
    if (newView === view) return;
    selectedOrderIdRef.current = null;
    setSelectedOrderId(null);
    setSelectedOrder(null);
    setIsMobileSheetOpen(false);
    setIsLoading(true);
    setIsLoadingMore(false);
    setErrorMessage(null);
    setView(newView);
    setStatusFilter('all');
  }, [view, setIsMobileSheetOpen]);

  // Xử lý chuyển đổi loại đơn (Tất cả / Tại bàn / Mang đi)
  const handleTypeChange = useCallback((newType: OrderTypeFilter) => {
    if (newType === typeFilter) return;
    selectedOrderIdRef.current = null;
    setSelectedOrderId(null);
    setSelectedOrder(null);
    setIsMobileSheetOpen(false);
    setIsLoading(true);
    setIsLoadingMore(false);
    setErrorMessage(null);
    setTypeFilter(newType);
  }, [typeFilter, setIsMobileSheetOpen]);

  // Xử lý chuyển đổi tab trạng thái
  const handleStatusChange = useCallback((newStatus: OrderStatusFilter) => {
    if (newStatus === statusFilter) return;
    selectedOrderIdRef.current = null;
    setSelectedOrderId(null);
    setSelectedOrder(null);
    setIsMobileSheetOpen(false);
    setIsLoading(true);
    setIsLoadingMore(false);
    setErrorMessage(null);
    setStatusFilter(newStatus);
  }, [statusFilter, setIsMobileSheetOpen]);

  // Xây dựng query chuẩn tuân thủ API contract R07
  const buildQuery = useCallback(
    (targetOrderId?: string | null): OwnerOrdersQuery => {
      const q: OwnerOrdersQuery = {
        view,
        limit: 50,
      };

      if (typeFilter !== 'all') {
        q.type = typeFilter;
      }

      if (statusFilter !== 'all') {
        q.status = statusFilter;
      }

      const activeOrderId = targetOrderId !== undefined ? targetOrderId : selectedOrderIdRef.current;
      if (activeOrderId) {
        q.orderId = activeOrderId;
      }

      return q;
    },
    [view, typeFilter, statusFilter]
  );

  // Authorized GET snapshots only; hints never mutate domain state.
  const queueSync = useAuthorizedSnapshot({
    scope: 'owner-orders:' + view + ':' + typeFilter + ':' + statusFilter,
    audience: 'owner',
    fetchSnapshot: signal => getOwnerOrders(buildQuery(), signal),
    onSnapshot: (data: ApiOwnerOrdersView) => {
      const fetchGen = ++fetchGenerationRef.current;
      setOrders(previous => data.orders.map(next => {
        const old = previous.find(o => o.id === next.id);
        return old && old.version > next.version ? old : next;
      }));
      setCounts(data.counts); setNextCursor(data.nextCursor); setLastUpdated(new Date());
      setErrorMessage(null); setIsLoading(false); setIsLoadingMore(false); setIsRefreshing(false); setIsLoadingDetail(false);
      const currentId = selectedOrderIdRef.current;
      const nextId = currentId && data.orders.some(o => o.id === currentId) ? currentId : data.orders[0]?.id ?? null;
      selectedOrderIdRef.current = nextId; setSelectedOrderId(nextId);
      if (!nextId) { setSelectedOrder(null); setIsMobileSheetOpen(false); }
      else if (data.detail?.id === nextId) {
        const detail = data.detail;
        setSelectedOrder(old => old?.id === detail.id && old.version > detail.version ? old : detail);
      } else {
        void getAuxiliaryOrders({ orderId: nextId, limit: 1 }).then(detail => {
          if (fetchGen === fetchGenerationRef.current && selectedOrderIdRef.current === nextId && detail.detail) {
            const fresh = detail.detail;
            setSelectedOrder(old => old?.id === fresh.id && old.version > fresh.version ? old : fresh);
          }
        }).catch(() => {});
      }
    },
    onError: err => {
      setIsLoading(false); setIsRefreshing(false);
      setErrorMessage(err instanceof MenuApiError ? err.error.message : 'Mất kết nối mạng. Đang thử cập nhật lại.');
    },
    onConnectionModeChange: mode => {
      if (mode === 'unauthorized') {
        cancelAuxiliary();
        setOrders([]); setSelectedOrder(null); setSelectedOrderId(null);
        selectedOrderIdRef.current = null;
        setErrorMessage('Phiên làm việc hết hạn. Vui lòng đăng nhập lại.');
      }
    },
  });
  const { retry: retryQueue } = queueSync;
  const loadOrders = useCallback(async (isManual = false) => {
    if (isManual) setIsRefreshing(true);
    await retryQueue();
    if (isManual) setIsRefreshing(false);
  }, [retryQueue]);

  // F05: Tải thêm đơn theo keyset pagination khi có nextCursor
  const handleLoadMore = useCallback(async () => {
    if (!nextCursor || isLoadingMore) return;
    setIsLoadingMore(true);
    const generation = fetchGenerationRef.current;

    try {
      const query = buildQuery();
      query.cursor = nextCursor;
      const data: ApiOwnerOrdersView = await getAuxiliaryOrders(query);
      if (generation !== fetchGenerationRef.current) return;

      // Deduplicate orders by ID khi nối trang
      setOrders((prev) => {
        const existingIds = new Set(prev.map((o) => o.id));
        const newOrders = data.orders.filter((o) => !existingIds.has(o.id));
        return [...prev, ...newOrders];
      });
      setNextCursor(data.nextCursor);
    } catch (err: unknown) {
      if (generation !== fetchGenerationRef.current) return;
      if (err instanceof MenuApiError) {
        showToast('error', err.error.message || 'Không thể tải thêm đơn cũ.');
      } else {
        showToast('error', 'Lỗi mạng khi tải thêm đơn hàng.');
      }
    } finally {
      if (generation === fetchGenerationRef.current) setIsLoadingMore(false);
    }
  }, [nextCursor, isLoadingMore, buildQuery, showToast, getAuxiliaryOrders]);

  // Chọn xem chi tiết một đơn (F04: Có generation guard)
  const handleSelectOrder = useCallback(
    async (orderId: string) => {
      setSelectedOrderId(orderId);
      selectedOrderIdRef.current = orderId;
      setIsMobileSheetOpen(true);

      // Nếu đơn này đã có lines trong selectedOrder hiện tại
      if (selectedOrder && selectedOrder.id === orderId && selectedOrder.lines) {
        return;
      }

      // Xóa snapshot order trước đó khi chuyển sang đơn mới để hiển thị skeleton
      if (selectedOrder && selectedOrder.id !== orderId) {
        setSelectedOrder(null);
      }

      const detailGen = ++detailGenerationRef.current;
      setIsLoadingDetail(true);
      try {
        const data = await getAuxiliaryOrders({ orderId, limit: 1 });
        if (detailGen !== detailGenerationRef.current) return;
        if (data.detail) {
          setSelectedOrder(data.detail);
        }
      } catch {
        if (detailGen !== detailGenerationRef.current) return;
        // Fallback: tìm trong initialOrders nếu có
        const found = initialOrders.find((o) => o.id === orderId);
        if (found) setSelectedOrder(found);
      } finally {
        if (detailGen === detailGenerationRef.current) {
          setIsLoadingDetail(false);
        }
      }
    },
    [initialOrders, selectedOrder, getAuxiliaryOrders, setIsMobileSheetOpen]
  );

  // =========================================================================
  // THAO TÁC 1: TIẾP NHẬN ĐƠN THEO FIFO (R08 POST /api/owner/queue/claim-next)
  return {
    view, typeFilter, statusFilter, orders, counts,
    selectedOrderId, setSelectedOrderId, selectedOrderIdRef, selectedOrder, setSelectedOrder,
    isLoadingDetail, isLoading, isRefreshing, errorMessage, lastUpdated, nextCursor,
    isLoadingMore, handleViewChange, handleTypeChange, handleStatusChange,
    handleLoadMore, handleSelectOrder, loadOrders, queueSync,
  };
}
