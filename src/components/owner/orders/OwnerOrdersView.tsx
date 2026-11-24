"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  X,
  AlertTriangle,
  CheckCircle2,
  Info,
  Inbox,
  RefreshCw,
  Bell,
} from "lucide-react";
import type { OrderDetail } from "../../../../docs/contracts/types";
import { QueueHeader } from "./QueueHeader";
import { useOwnerOrderActions } from "./use-owner-order-actions";
import { OrderFilters } from "./OrderFilters";
import { OrderQueueCard } from "./OrderQueueCard";
import { ClaimNextButton } from "./ClaimNextButton";
import { OrderDetailPanel } from "./OrderDetailPanel";
import { TakeawayPickupVerificationDialog } from "./TakeawayPickupVerificationDialog";
import { TakeawayCashConfirmDialog } from "./TakeawayCashConfirmDialog";
import { DineInCancelOrderDialog } from "./DineInCancelOrderDialog";
import { OrdersPaginationFooter } from "./OrdersPaginationFooter";
import { resolvePaginationCounts } from "./orders-pagination-types";
import { useOrdersInfiniteScroll } from "./use-orders-infinite-scroll";
import { OrdersQueueSkeleton, OrderDetailSkeleton } from "../OwnerTabSkeletons";
import type { ConnectionViewState } from "@/components/realtime";
import { useOwnerOrdersQuery } from "./use-owner-orders-query";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import { soundManager } from "@/lib/audio/sound-manager";
import { soundDeduplicator } from "@/lib/audio/sound-deduplicator";
import { useSound } from "@/hooks/use-sound";

export interface OwnerOrdersViewProps {
  initialOrders?: OrderDetail[];
  storeName?: string;
  connectionState?: ConnectionViewState;
  onRetryConnection?: () => void;
  className?: string;
}

interface ToastNotice {
  type: "success" | "info" | "error";
  message: string;
}

/**
 * OwnerOrdersView — Giao diện Tab Đơn hàng chuẩn Minimal Emerald POS (P3-G02).
 * - Bố cục Desktop (>=1024px) 70/30: Cột trái hàng đợi scrollable, cột phải chi tiết phiếu đơn.
 * - Bố cục Mobile/Tablet (<1024px): 1 cột mượt mà, chạm thẻ mở Sheet chi tiết.
 * - Kết nối thực tế API Codex:
 *   + R07: GET /api/owner/orders (danh sách + đếm số lượng toàn quán + detail trong 1 MVCC snapshot)
 *   + R08: POST /api/owner/queue/claim-next (tiếp nhận đơn theo đúng FIFO với stable requestId)
 *   + R09: POST /api/owner/orders/:id/ready (chuyển đơn preparing sang ready)
 *   + R10: POST /api/owner/orders/:id/complete (chuyển đơn ready Dine-in sang completed)
 * - Tuyệt đối tuân thủ FIFO: Không có nút claim trên từng thẻ riêng lẻ; chỉ nhận việc qua nút trung tâm.
 */
export const OwnerOrdersView: React.FC<OwnerOrdersViewProps> = ({
  initialOrders = [],
  connectionState,
  onRetryConnection,
  className = "",
}) => {
  // Sound Manager Hook cho Admin POS
  const { isEnabled: isSoundEnabled, toggleSound } = useSound();

  // 6. Thông báo Toast nổi
  const [toast, setToast] = useState<ToastNotice | null>(null);

  // 7. Sheet chi tiết trên mobile
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState<boolean>(false);
  useScrollLock(isMobileSheetOpen);
  const [isSheetClosing, setIsSheetClosing] = useState<boolean>(false);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, []);

  const showToast = useCallback(
    (type: "success" | "info" | "error", message: string) => {
      setToast({ type, message });
      const timer = setTimeout(() => {
        timers.current.delete(timer);
        setToast((cur) => (cur?.message === message ? null : cur));
      }, 4000);
      timers.current.add(timer);
    },
    [],
  );

  const queryResult = useOwnerOrdersQuery({ initialOrders, setIsMobileSheetOpen, showToast });
  const {
    view,
    typeFilter,
    statusFilter,
    orders,
    counts,
    selectedOrderId,
    setSelectedOrderId,
    selectedOrderIdRef,
    selectedOrder,
    setSelectedOrder,
    isLoadingDetail,
    isLoading,
    isRefreshing,
    errorMessage,
    lastUpdated,
    nextCursor,
    isLoadingMore,
    handleViewChange,
    handleTypeChange,
    handleStatusChange,
    handleLoadMore,
    handleSelectOrder,
    loadOrders,
    queueSync,
  } = queryResult;

  // Scroll container ref cho danh sách đơn hàng để IntersectionObserver gắn chính xác root
  const listContainerRef = useRef<HTMLDivElement>(null);

  // Nhận diện đơn mới xuất hiện trong thời gian thực khi đang cuộn xem các trang cũ
  const [hasNewOrdersPending, setHasNewOrdersPending] = useState<boolean>(false);
  const previousFirstOrderIdRef = useRef<string | null>(orders[0]?.id ?? null);

  useEffect(() => {
    const currentFirstId = orders[0]?.id ?? null;
    const previousFirstId = previousFirstOrderIdRef.current;
    previousFirstOrderIdRef.current = currentFirstId;

    if (
      previousFirstId &&
      currentFirstId &&
      previousFirstId !== currentFirstId &&
      listContainerRef.current &&
      listContainerRef.current.scrollTop > 120
    ) {
      const timer = setTimeout(() => {
        setHasNewOrdersPending(true);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [orders]);

  // Baseline initialization & Realtime Sound Triggers cho Admin POS
  const hasInitializedOrdersBaselineRef = useRef(false);

  useEffect(() => {
    if (!hasInitializedOrdersBaselineRef.current) {
      const initialPool = orders.length > 0 ? orders : initialOrders;
      if (initialPool.length > 0) {
        const baselineKeys = initialPool.flatMap((o) => [
          `new-order:${o.id}`,
          ...(o.status === "ready" || o.status === "completed" ? [`order-ready:${o.id}`] : []),
          ...(o.paymentStatus === "paid" ? [`payment-success:order:${o.id}`, `payment-success:takeaway:${o.id}`] : []),
        ]);
        soundDeduplicator.seedBaseline(baselineKeys);
      }
      hasInitializedOrdersBaselineRef.current = true;
      return;
    }

    // Xử lý các sự kiện đơn hàng mới hoặc chuyển trạng thái
    for (const order of orders) {
      // 1. Khách gửi đơn mới / Đơn mới vào hàng đợi chờ xử lý (accepted)
      if (order.status === "accepted") {
        if (soundDeduplicator.checkAndMark(`new-order:${order.id}`)) {
          void soundManager.playNewOrder("admin");
        }
      }

      // 2. Đơn hoàn thành chế biến (ready)
      if (order.status === "ready") {
        if (soundDeduplicator.checkAndMark(`order-ready:${order.id}`)) {
          void soundManager.playOrderReady("admin");
        }
      }

      // 3. Thanh toán VietQR / nhân viên xác nhận thành công (paid)
      if (order.paymentStatus === "paid") {
        if (soundDeduplicator.checkAndMark(`payment-success:order:${order.id}`)) {
          void soundManager.playPaymentSuccess("admin");
        }
      }
    }
  }, [orders, initialOrders]);

  // Thu nhận các trường mở rộng theo P02 contract (docs/handoffs/OWNER_ORDERS_P02_API_CONTRACT.md)
  const p02Props = queryResult as unknown as {
    total?: number | null;
    refreshAvailable?: boolean;
    needsRevalidation?: boolean;
    applyRefresh?: () => Promise<void>;
  };
  const explicitTotal = p02Props.total;
  const isRefreshAvailable = Boolean(p02Props.refreshAvailable || hasNewOrdersPending);

  const {
    isClaiming,
    isActionPending,
    pendingActionType,
    pendingActionOrderId,
    takeawayVerifyingOrder,
    setTakeawayVerifyingOrder,
    cashConfirmingOrder,
    setCashConfirmingOrder,
    cancellingOrder,
    setCancellingOrder,
    handleClaimNext,
    handleMarkReady,
    handleComplete,
    handleVerifyTakeawayPickup,
    handleConfirmTakeawayPickup,
    handleOpenCashConfirm,
    handleConfirmCashPayment,
    handleOpenCancelOrder,
    handleConfirmCancelOrder,
  } = useOwnerOrderActions({
    selectedOrderId,
    selectedOrderIdRef,
    setSelectedOrderId,
    setSelectedOrder,
    showToast,
    loadOrders,
  });

  const handleCloseMobileSheet = useCallback(() => {
    setIsSheetClosing(true);
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setIsMobileSheetOpen(false);
      setIsSheetClosing(false);
    }, 180);
    timers.current.add(timer);
  }, []);

  const onFiltersViewChange = useCallback(
    (newView: Parameters<typeof handleViewChange>[0]) => {
      setHasNewOrdersPending(false);
      handleViewChange(newView);
    },
    [handleViewChange],
  );

  const onFiltersTypeChange = useCallback(
    (newType: Parameters<typeof handleTypeChange>[0]) => {
      setHasNewOrdersPending(false);
      handleTypeChange(newType);
    },
    [handleTypeChange],
  );

  const onFiltersStatusChange = useCallback(
    (newStatus: Parameters<typeof handleStatusChange>[0]) => {
      setHasNewOrdersPending(false);
      handleStatusChange(newStatus);
    },
    [handleStatusChange],
  );

  const handleApplyRefreshOrScroll = useCallback(async () => {
    setHasNewOrdersPending(false);
    if (p02Props.applyRefresh) {
      await p02Props.applyRefresh();
    }
    listContainerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [p02Props]);

  // Hook Infinite Scroll với root là chính scroll container nội bộ (không gán window toàn cục)
  const { sentinelRef } = useOrdersInfiniteScroll({
    containerRef: listContainerRef,
    hasMore: Boolean(nextCursor),
    isLoadingMore,
    isLoading,
    isRefreshing,
    hasError: Boolean(errorMessage),
    onLoadMore: handleLoadMore,
    rootMargin: "200px 0px",
  });

  // Tính toán số lượng hiển thị và nhãn theo chuẩn P02
  const paginationCounts = resolvePaginationCounts({
    view,
    typeFilter,
    statusFilter,
    loadedCount: orders.length,
    counts,
    hasMore: Boolean(nextCursor),
    isLoading,
    isRefreshing,
    explicitTotalMatching: explicitTotal,
  });

  const activeConnectionState: ConnectionViewState =
    connectionState || queueSync.state;

  return (
    <div
      className={`flex flex-col h-full min-h-0 overflow-hidden space-y-3 sm:space-y-4 ${className}`}
    >
      {/* 1. Header Đơn Hàng & Counts */}
      <div className="shrink-0">
        <QueueHeader
          counts={counts}
          lastUpdated={lastUpdated}
          isLoading={isRefreshing}
          onRefresh={() => loadOrders(true)}
          isSoundEnabled={isSoundEnabled}
          onToggleSound={toggleSound}
          connectionState={activeConnectionState}
          onRetryConnection={onRetryConnection || (() => loadOrders(true))}
        />
      </div>

      {/* 2. Thông báo Toast nổi nếu có */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`shrink-0 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 shadow-sm animate-dialog-card-in ${
            toast.type === "success"
              ? "bg-[#E8F4F0] text-[#165B4B] border border-[#C6E7DC]"
              : toast.type === "error"
                ? "bg-[#FEF3F2] text-[#D92D20] border border-[#FECDCA]"
                : "bg-[#F0F9FF] text-[#026AA2] border border-[#B9E6FE]"
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#165B4B]" />
            ) : toast.type === "error" ? (
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#D92D20]" />
            ) : (
              <Info className="w-4 h-4 shrink-0 text-[#026AA2]" />
            )}
            <span>{toast.message}</span>
          </div>

          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-1 rounded hover:bg-black/5"
            aria-label="Đóng thông báo"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 3. Bố cục 2 cột Desktop (70/30) / 1 cột Mobile */}
      <div className="flex-1 flex flex-col lg:flex-row gap-5 min-h-0 overflow-hidden">
        {/* ===================================================================
            CỘT TRÁI (~68% trên Desktop): Danh sách hàng đợi & nút FIFO
           =================================================================== */}
        <section className="flex-1 lg:w-[65%] xl:w-[68%] flex flex-col min-h-0 overflow-hidden">
          {/* Bộ lọc Hàng đợi / Lịch sử / Loại đơn / Trạng thái */}
          <div className="shrink-0 mb-2">
            <OrderFilters
              view={view}
              onViewChange={onFiltersViewChange}
              typeFilter={typeFilter}
              onTypeChange={onFiltersTypeChange}
              statusFilter={statusFilter}
              onStatusChange={onFiltersStatusChange}
              totalOrders={paginationCounts.chipTotal}
              exceptionCount={counts.paymentException}
              isLoading={isLoading}
            />
          </div>

          {/* Thanh tóm tắt số lượng đơn và trạng thái cập nhật (P02) */}
          <div className="shrink-0 flex items-center justify-between text-xs text-[#727B77] px-1 pb-2 select-none">
            <div className="flex items-center gap-1.5 font-medium">
              <span data-testid="orders-count-summary" className="text-[#55605C]">
                {paginationCounts.summaryText}
              </span>
              {isRefreshing && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1D725E] bg-[#E8F4F0] px-2 py-0.5 rounded-full border border-[#C6E7DC]/60">
                  <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                  <span>Đang cập nhật…</span>
                </span>
              )}
            </div>
          </div>

          {/* Nút Nhận đơn tiếp theo FIFO duy nhất */}
          {view === "queue" && (
            <div className="shrink-0 mb-3">
              <ClaimNextButton
                hasAcceptedOrders={counts.accepted > 0}
                isClaiming={isClaiming}
                onClaimNext={handleClaimNext}
              />
            </div>
          )}

          {/* Danh sách đơn cuộn mượt mà có scrollbar thanh lịch */}
          <div
            ref={listContainerRef}
            className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1.5 focus:outline-none custom-scrollbar max-h-[calc(100dvh-280px)] lg:max-h-none"
          >
            {isLoading ? (
              <OrdersQueueSkeleton />
            ) : errorMessage && orders.length === 0 ? (
              <div className="p-8 text-center bg-white rounded-2xl border border-[#E9ECEA] space-y-3">
                <AlertTriangle className="w-10 h-10 text-[#D92D20] mx-auto" />
                <p className="text-sm font-bold text-[#1D2522]">
                  Không tải được đơn hàng
                </p>
                <p className="text-xs text-[#727B77]">{errorMessage}</p>
                <button
                  type="button"
                  onClick={() => loadOrders(true)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#1D725E] text-white hover:bg-[#165B4B]"
                >
                  Thử lại
                </button>
              </div>
            ) : orders.length === 0 ? (
              <div className="p-12 text-center bg-[#FAFBFB] rounded-2xl border border-[#E9ECEA] space-y-2">
                <Inbox className="w-10 h-10 text-[#A0A8A5] mx-auto" />
                <p className="text-sm font-bold text-[#1D2522]">
                  Chưa có đơn hàng nào
                </p>
                <p className="text-xs text-[#727B77]">
                  {view === "queue"
                    ? "Không có đơn nào cần xử lý trong bộ lọc hiện tại."
                    : view === "exceptions"
                      ? "Không có đơn hàng nào cần đối soát hoặc đang chờ thanh toán."
                      : "Chưa có lịch sử đơn hàng hoàn tất hoặc hủy."}
                </p>
              </div>
            ) : (
              <>
                {/* Banner thông báo đơn mới khi người dùng đang cuộn phía dưới (P02) */}
                {isRefreshAvailable && (
                  <div className="sticky top-2 z-10 flex justify-center animate-dialog-card-in">
                    <button
                      type="button"
                      onClick={handleApplyRefreshOrScroll}
                      className="py-1.5 px-3.5 rounded-full bg-[#1D725E] hover:bg-[#165B4B] text-white text-xs font-bold shadow-md flex items-center gap-1.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                      aria-label={
                        p02Props.refreshAvailable
                          ? "Có đơn mới, cập nhật danh sách"
                          : "Có đơn mới, cuộn lên đầu danh sách"
                      }
                      data-testid="orders-new-order-banner"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>
                        {p02Props.refreshAvailable
                          ? "Có đơn mới · Cập nhật danh sách"
                          : "Có đơn mới · Cuộn lên đầu"}
                      </span>
                    </button>
                  </div>
                )}

                {orders.map((order) => (
                  <OrderQueueCard
                    key={order.id}
                    order={order}
                    isSelected={selectedOrderId === order.id}
                    isLoading={isLoadingDetail && selectedOrderId === order.id}
                    onSelect={() => handleSelectOrder(order.id)}
                    showFullReceivedAt={view === "history"}
                  />
                ))}

                {/* Điều khiển phân trang P02: Tự động tải với Sentinel + Fallback button */}
                <OrdersPaginationFooter
                  sentinelRef={sentinelRef}
                  hasMore={Boolean(nextCursor)}
                  isLoadingMore={isLoadingMore}
                  loadedCount={orders.length}
                  totalCount={paginationCounts.totalCount}
                  loadMoreLabel={paginationCounts.loadMoreLabel}
                  errorMessage={
                    errorMessage && orders.length > 0 ? errorMessage : null
                  }
                  onLoadMore={handleLoadMore}
                  onRetry={handleLoadMore}
                />
              </>
            )}
          </div>
        </section>

        {/* ===================================================================
            CỘT PHẢI (~32% trên Desktop): Chi tiết phiếu đơn & Action
           =================================================================== */}
        <aside className="hidden lg:flex lg:w-[35%] xl:w-[32%] flex-col min-h-0 h-full overflow-hidden">
          {isLoading ? (
            <OrderDetailSkeleton />
          ) : (
            <OrderDetailPanel
              order={selectedOrder}
              showFullReceivedAt={view === "history"}
              isLoadingDetail={isLoadingDetail}
              isActionPending={isActionPending}
              pendingActionType={pendingActionType}
              pendingActionOrderId={pendingActionOrderId}
              onMarkReady={handleMarkReady}
              onComplete={handleComplete}
              onVerifyTakeawayPickup={handleVerifyTakeawayPickup}
              onOpenCashConfirm={handleOpenCashConfirm}
              onOpenCancel={handleOpenCancelOrder}
            />
          )}
        </aside>
      </div>

      {/* =====================================================================
          MOBILE SHEET CHI TIẾT (< 1024px): Slide-up Sheet có animation
         ===================================================================== */}
      {isMobileSheetOpen && (selectedOrder || isLoadingDetail) && (
        <div
          className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs lg:hidden ${
            isSheetClosing
              ? "animate-dialog-backdrop-out"
              : "animate-dialog-backdrop-in"
          }`}
          role="dialog"
          aria-modal="true"
          onClick={handleCloseMobileSheet}
        >
          <div
            className={`bg-white w-full sm:max-w-lg rounded-t-[28px] sm:rounded-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-[#E9ECEA] ${
              isSheetClosing
                ? "animate-sheet-slide-down"
                : "animate-sheet-slide-up"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Sheet mobile */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E9ECEA] bg-[#FAFBFB]">
              <span className="text-xs font-bold text-[#727B77] uppercase tracking-wider">
                Chi tiết phiếu đơn
              </span>
              <button
                type="button"
                onClick={handleCloseMobileSheet}
                className="w-8 h-8 rounded-full bg-[#F1F3F2] hover:bg-[#E9ECEA] flex items-center justify-center text-[#55605C] transition-colors"
                aria-label="Đóng chi tiết"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Nội dung panel chi tiết */}
            <div className="flex-1 overflow-hidden">
              <OrderDetailPanel
                order={selectedOrder}
                showFullReceivedAt={view === "history"}
                isLoadingDetail={isLoadingDetail}
                isActionPending={isActionPending}
                pendingActionType={pendingActionType}
                pendingActionOrderId={pendingActionOrderId}
                onMarkReady={handleMarkReady}
                onComplete={handleComplete}
                onVerifyTakeawayPickup={handleVerifyTakeawayPickup}
                onOpenCashConfirm={handleOpenCashConfirm}
                onOpenCancel={handleOpenCancelOrder}
              />
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          DIALOG XÁC MINH MÃ NHẬN MÓN MANG ĐI (P4-G03)
         ===================================================================== */}
      <TakeawayPickupVerificationDialog
        order={takeawayVerifyingOrder}
        isOpen={!!takeawayVerifyingOrder}
        onClose={() => setTakeawayVerifyingOrder(null)}
        onConfirmPickup={handleConfirmTakeawayPickup}
        onRefreshOrders={() => loadOrders(false)}
      />

      {/* =====================================================================
          DIALOG XÁC NHẬN ĐÃ NHẬN TIỀN MẶT
         ===================================================================== */}
      <TakeawayCashConfirmDialog
        order={cashConfirmingOrder}
        isOpen={Boolean(cashConfirmingOrder)}
        onClose={() => setCashConfirmingOrder(null)}
        onConfirmCashPayment={handleConfirmCashPayment}
      />

      {/* =====================================================================
          DIALOG / DRAWER XÁC NHẬN HỦY ĐƠN HÀNG TẠI BÀN (C01)
         ===================================================================== */}
      <DineInCancelOrderDialog
        order={cancellingOrder}
        isOpen={Boolean(cancellingOrder)}
        onClose={() => setCancellingOrder(null)}
        onConfirmCancel={handleConfirmCancelOrder}
      />
    </div>
  );
};
