"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  X,
  AlertTriangle,
  CheckCircle2,
  Info,
  Inbox,
  Loader2,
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
import { OrdersQueueSkeleton, OrderDetailSkeleton } from "../OwnerTabSkeletons";
import type { ConnectionViewState } from "@/components/realtime";
import { useOwnerOrdersQuery } from "./use-owner-orders-query";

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
  // 6. Thông báo Toast nổi
  const [toast, setToast] = useState<ToastNotice | null>(null);

  // 7. Sheet chi tiết trên mobile
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState<boolean>(false);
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
  } = useOwnerOrdersQuery({ initialOrders, setIsMobileSheetOpen, showToast });

  const {
    isClaiming,
    isActionPending,
    pendingActionType,
    takeawayVerifyingOrder,
    setTakeawayVerifyingOrder,
    cashConfirmingOrder,
    setCashConfirmingOrder,
    handleClaimNext,
    handleMarkReady,
    handleComplete,
    handleVerifyTakeawayPickup,
    handleConfirmTakeawayPickup,
    handleOpenCashConfirm,
    handleConfirmCashPayment,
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
          <div className="shrink-0 mb-3">
            <OrderFilters
              view={view}
              onViewChange={handleViewChange}
              typeFilter={typeFilter}
              onTypeChange={handleTypeChange}
              statusFilter={statusFilter}
              onStatusChange={handleStatusChange}
              totalOrders={orders.length}
              exceptionCount={counts.paymentException}
              isLoading={isLoading}
            />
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
          <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1.5 focus:outline-none custom-scrollbar max-h-[calc(100dvh-280px)] lg:max-h-none">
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
                {orders.map((order) => (
                  <OrderQueueCard
                    key={order.id}
                    order={order}
                    isSelected={selectedOrderId === order.id}
                    isLoading={isLoadingDetail && selectedOrderId === order.id}
                    onSelect={() => handleSelectOrder(order.id)}
                  />
                ))}

                {/* Keyset Pagination Load More (F05) */}
                {nextCursor && (
                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      disabled={isLoadingMore}
                      onClick={handleLoadMore}
                      className="w-full py-2.5 rounded-xl border border-[#E9ECEA] bg-white hover:bg-[#F7F8F7] text-xs font-semibold text-[#1D725E] transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {isLoadingMore ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Đang tải thêm đơn...</span>
                        </>
                      ) : (
                        <span>Tải thêm đơn cũ hơn</span>
                      )}
                    </button>
                  </div>
                )}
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
              isLoadingDetail={isLoadingDetail}
              isActionPending={isActionPending}
              pendingActionType={pendingActionType}
              onMarkReady={handleMarkReady}
              onComplete={handleComplete}
              onVerifyTakeawayPickup={handleVerifyTakeawayPickup}
              onOpenCashConfirm={handleOpenCashConfirm}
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
                isLoadingDetail={isLoadingDetail}
                isActionPending={isActionPending}
                pendingActionType={pendingActionType}
                onMarkReady={handleMarkReady}
                onComplete={handleComplete}
                onVerifyTakeawayPickup={handleVerifyTakeawayPickup}
                onOpenCashConfirm={handleOpenCashConfirm}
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
    </div>
  );
};
