"use client";

/**
 * ORDER TRACKING VIEW — QR Ordering Minimal MVP (P3-G01)
 *
 * Màn hình theo dõi tiến độ đơn hàng tại bàn (/order/[id]):
 * - Render trạng thái chuẩn từ API:
 *   + accepted (Chờ làm / Đã nhận đơn)
 *   + preparing (Đang làm / Đang chế biến)
 *   + ready (Sẵn sàng phục vụ)
 *   + completed (Đã giao / Đã phục vụ)
 *   + cancelled (Đã hủy)
 * - Progress stepper 4 bước tối giản, kết hợp màu sắc, biểu tượng và chữ tiếng Việt rõ ràng.
 * - Danh sách món, tùy chọn, ghi chú và đơn giá snapshot từ máy chủ.
 * - Tự động làm mới (polling tiết chế 12s) khi tab đang mở, tự động cleanup khi rời trang hoặc khi đơn đã hoàn thành/hủy.
 * - Hỗ trợ đầy đủ màn hình tải, lỗi 403/404/410/mất mạng.
 */

import React, { useEffect, useRef } from "react";
import { useOrderTrackingSnapshot } from "@/features/realtime/use-order-tracking-snapshot";
import { useRouter } from "next/navigation";
import {
  XCircle,
  RefreshCw,
  PlusCircle,
  AlertTriangle,
  ArrowLeft,
  Receipt,
} from "lucide-react";
import type {
  OrderDetail,
  OrderStatus,
} from "../../../../docs/contracts/types";
import {
  saveActiveOrderSummary,
  type ActiveOrderSummary,
} from "./active-order-storage";
import { isPaymentReviewRequired } from "@/lib/validations/orders";
import { TakeawayPaymentView } from "../payment/TakeawayPaymentView";
import { OrderTrackingStatusPanel } from "./OrderTrackingStatusPanel";
import type { ConnectionViewState } from "@/components/realtime";
import { OrderTrackingDetails } from "./OrderTrackingDetails";
import { TakeawayPickupCard } from "./TakeawayPickupCard";
import { soundManager } from "@/lib/audio/sound-manager";
import { soundDeduplicator } from "@/lib/audio/sound-deduplicator";

export interface OrderTrackingViewProps {
  orderId: string;
  qrCode?: string;
  initialOrder?: OrderDetail | null;
  isDemo?: boolean;
  demoStatus?: OrderStatus;
  connectionState?: ConnectionViewState;
  onRetryConnection?: () => void;
  className?: string;
}

export const OrderTrackingSkeleton: React.FC<{
  className?: string;
  qrCode?: string;
}> = ({ className = "", qrCode }) => {
  return (
    <div
      className={`min-h-screen bg-[#F5F6F5] text-[#1D2522] ${className}`}
      role="status"
      aria-busy="true"
      aria-label="Đang tải thông tin đơn hàng..."
    >
      <div className="w-full max-w-lg mx-auto bg-white min-h-screen shadow-sm flex flex-col pb-12 animate-pulse">
        {/* 1. Header Navigation Skeleton */}
        <header className="px-4 py-3 border-b border-[#E9ECEA] bg-white flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-2.5">
            {qrCode && (
              <div className="w-9 h-9 rounded-xl bg-[#F7F8F7] border border-[#E9ECEA]" />
            )}
            <div className="space-y-1.5">
              <div className="w-36 h-4 bg-[#E9ECEA] rounded" />
              <div className="w-24 h-3 bg-[#F7F8F7] rounded" />
            </div>
          </div>
          <div className="w-20 h-9 rounded-xl bg-[#F7F8F7] border border-[#E9ECEA]" />
        </header>

        {/* 2. Hero Stepper Skeleton */}
        <div className="p-4 bg-[#FAFBFB] border-b border-[#E9ECEA] space-y-4">
          <div className="flex items-center justify-between">
            <div className="w-28 h-3.5 bg-[#E9ECEA] rounded" />
            <div className="w-24 h-4 bg-[#E8F4F0] rounded" />
          </div>

          <div className="py-2">
            <div className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="flex flex-col items-center text-center space-y-2"
                >
                  <div className="w-10 h-10 rounded-full bg-[#E9ECEA]" />
                  <div className="w-14 h-3 bg-[#F7F8F7] rounded" />
                  <div className="w-10 h-2.5 bg-[#F7F8F7] rounded" />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 3. Items Snapshot Skeleton */}
        <div className="p-4 space-y-4 flex-1">
          <div className="bg-white rounded-2xl border border-[#E9ECEA] p-4 space-y-3 shadow-xs">
            <div className="flex items-center justify-between border-b border-[#E9ECEA] pb-2.5">
              <div className="w-32 h-3.5 bg-[#E9ECEA] rounded" />
              <div className="w-12 h-3.5 bg-[#E8F4F0] rounded" />
            </div>

            <div className="space-y-3 pt-1">
              {[1, 2].map((i) => (
                <div key={i} className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 flex-1">
                    <div className="w-5 h-5 rounded bg-[#F7F8F7] border border-[#E9ECEA]" />
                    <div className="space-y-1 flex-1">
                      <div className="w-32 h-4 bg-[#E9ECEA] rounded" />
                      <div className="w-20 h-3 bg-[#F7F8F7] rounded" />
                    </div>
                  </div>
                  <div className="w-16 h-4 bg-[#E9ECEA] rounded" />
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#E9ECEA] flex items-center justify-between">
              <div className="w-16 h-4 bg-[#E9ECEA] rounded" />
              <div className="w-24 h-5 bg-[#E8F4F0] rounded" />
            </div>
          </div>

          {/* Info note box */}
          <div className="p-3.5 rounded-2xl bg-[#FAFBFB] border border-[#E9ECEA] flex items-start gap-2.5">
            <div className="w-4 h-4 rounded bg-[#E9ECEA] shrink-0 mt-0.5" />
            <div className="space-y-1.5 flex-1">
              <div className="w-28 h-3.5 bg-[#E9ECEA] rounded" />
              <div className="w-full h-3 bg-[#F7F8F7] rounded" />
            </div>
          </div>
        </div>

        {/* 4. Bottom Sticky Action Skeleton */}
        <div className="p-4 bg-white border-t border-[#E9ECEA] sticky bottom-0">
          <div className="w-full h-12 rounded-xl bg-[#E8F4F0]" />
        </div>
      </div>
    </div>
  );
};

export const OrderTrackingView: React.FC<OrderTrackingViewProps> = ({
  orderId,
  qrCode,
  initialOrder = null,
  onRetryConnection,
  className = "",
}) => {
  const router = useRouter();
  const tracking = useOrderTrackingSnapshot(orderId, initialOrder);
  const {
    order,
    isLoading,
    isRefreshing,
    errorMessage,
    errorCode,
    pickupCode,
    pickupMessage,
    isLoadingPickup,
    loadOrder,
  } = tracking;

  // Đồng bộ trạng thái đơn hàng sang sessionStorage và broadcast cho các màn hình khác
  useEffect(() => {
    if (order) {
      const summary: ActiveOrderSummary = {
        id: order.id,
        ticketNo: order.ticketNo ?? 0,
        status: order.status,
        itemCount: order.itemCount,
        totalVnd: order.totalVnd,
        tableLabel: order.table ? order.table.label : undefined,
        updatedAt: new Date().toISOString(),
      };
      saveActiveOrderSummary(summary, qrCode);
    }
  }, [order, qrCode]);

  // Baseline initialization & Realtime Sound Triggers cho Customer (Đơn hàng sẵn sàng phục vụ)
  const hasInitializedOrderReadyRef = useRef(false);

  useEffect(() => {
    if (!order) return;

    if (!hasInitializedOrderReadyRef.current) {
      if (order.status === "ready" || order.status === "completed") {
        soundDeduplicator.seedBaseline([`order-ready:${order.id}`]);
      }
      hasInitializedOrderReadyRef.current = true;
      return;
    }

    // Khi đơn của chính khách chuyển sang sẵn sàng (ready)
    if (order.status === "ready") {
      if (soundDeduplicator.checkAndMark(`order-ready:${order.id}`)) {
        void soundManager.playOrderReady("customer");
      }
    }
  }, [order]);

  const handleManualRefresh = () => {
    loadOrder(true);
  };

  const handleOrderMore = () => {
    if (qrCode) {
      router.push(`/q/${encodeURIComponent(qrCode)}`);
    } else {
      router.back();
    }
  };

  // Skeleton loading khi đang fetch ban đầu
  if (isLoading || (order && order.id !== orderId)) {
    return <OrderTrackingSkeleton className={className} qrCode={qrCode} />;
  }

  // Màn hình lỗi (404, 403, 410, mất mạng)
  if (errorMessage || !order) {
    return (
      <div
        className={`min-h-screen bg-[#F5F6F5] p-4 flex flex-col items-center justify-center ${className}`}
      >
        <div className="w-full max-w-lg bg-white rounded-2xl p-6 border border-[#E9ECEA] shadow-xs text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-[#FEF3F2] border border-[#FECDCA] text-[#D92D20] mx-auto flex items-center justify-center">
            {errorCode === "ORDER_NOT_FOUND" ? (
              <XCircle className="w-8 h-8" />
            ) : (
              <AlertTriangle className="w-8 h-8" />
            )}
          </div>

          <h3 className="text-base font-bold text-[#1D2522]">
            {errorCode === "ORDER_NOT_FOUND"
              ? "Không tìm thấy đơn hàng"
              : "Thông báo"}
          </h3>

          <p className="text-xs text-[#55605C] leading-relaxed max-w-sm mx-auto">
            {errorMessage || "Không thể hiển thị thông tin đơn hàng."}
          </p>

          <div className="pt-2 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => loadOrder(true)}
              className="w-full h-11 rounded-xl text-xs font-bold bg-[#1D725E] hover:bg-[#165B4B] text-white flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Thử lại</span>
            </button>

            {qrCode && (
              <button
                type="button"
                onClick={handleOrderMore}
                className="w-full h-11 rounded-xl text-xs font-bold bg-[#FAFBFB] hover:bg-[#E9ECEA] text-[#55605C] border border-[#E9ECEA] flex items-center justify-center gap-2 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Quay lại thực đơn</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Nếu là đơn Takeaway đang chờ thanh toán hoặc cần đối soát -> hiển thị TakeawayPaymentView
  if (
    order.type === "takeaway" &&
    (order.status === "pending_payment" ||
      (order.status === "cancelled" && order.payment.status === "expired"))
  ) {
    return (
      <TakeawayPaymentView
        order={order}
        qrCode={qrCode}
        connectionState={tracking.connectionState}
        onRetryConnection={onRetryConnection}
        onCheckStatus={() => loadOrder(true)}
        onBackToMenu={handleOrderMore}
        onTrackOrder={() => loadOrder(true)}
        onPaymentRenewed={(replacement) =>
          router.replace(
            `/order/${encodeURIComponent(replacement.id)}${qrCode ? `?qrCode=${encodeURIComponent(qrCode)}` : ""}`,
          )
        }
        className={
          className || "h-screen h-[100dvh] max-h-screen max-h-[100dvh]"
        }
      />
    );
  }

  if (order.type === "takeaway" && order.status === "payment_exception") {
    return (
      <TakeawayPaymentView
        order={order}
        qrCode={qrCode}
        uiStatus="review_required"
        connectionState={tracking.connectionState}
        onRetryConnection={onRetryConnection}
        onCheckStatus={() => loadOrder(true)}
        onBackToMenu={handleOrderMore}
        onTrackOrder={() => loadOrder(true)}
        onPaymentRenewed={(replacement) =>
          router.replace(
            `/order/${encodeURIComponent(replacement.id)}${qrCode ? `?qrCode=${encodeURIComponent(qrCode)}` : ""}`,
          )
        }
        className={
          className || "h-screen h-[100dvh] max-h-screen max-h-[100dvh]"
        }
      />
    );
  }

  const isHold = isPaymentReviewRequired(order);
  const ticketDisplay =
    order.ticketNo !== null && order.ticketNo !== undefined
      ? `#${String(order.ticketNo).padStart(3, "0")}`
      : `#${order.id.slice(0, 6).toUpperCase()}`;

  const formattedTotal =
    new Intl.NumberFormat("vi-VN").format(order.totalVnd) + " đ";

  return (
    <div className={`min-h-screen bg-[#F5F6F5] text-[#1D2522] ${className}`}>
      <div className="w-full max-w-lg mx-auto bg-white min-h-screen shadow-sm flex flex-col pb-12">
        {/* ===================================================================
            1. Header Thanh Điều Hướng
           =================================================================== */}
        <header className="px-4 py-3 border-b border-[#E9ECEA] bg-white flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-2.5">
            {qrCode && (
              <button
                type="button"
                onClick={handleOrderMore}
                className="w-9 h-9 rounded-xl bg-[#F7F8F7] hover:bg-[#E9ECEA] text-[#1D2522] flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                aria-label="Quay lại thực đơn"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <h1 className="text-sm font-bold text-[#1D2522] leading-tight">
                Tiến độ đơn {ticketDisplay}
              </h1>
              <p className="text-[11px] text-[#727B77] mt-0.5">
                {order.type === "takeaway"
                  ? "Quầy nhận món · Mua mang đi"
                  : `${order.table?.label || "Bàn phục vụ"} · Ăn tại bàn`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="h-9 px-3 rounded-xl bg-[#F7F8F7] hover:bg-[#E9ECEA] text-xs font-semibold text-[#1D725E] flex items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] disabled:opacity-50"
              aria-label="Làm mới trạng thái đơn"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              />
              <span>{isRefreshing ? "Đang tải..." : "Làm mới"}</span>
            </button>
          </div>
        </header>

        {/* ===================================================================
            2. Thẻ Trạng Thái & Stepper Tiến Độ (Progress Stepper)
           =================================================================== */}
        <OrderTrackingStatusPanel order={order} isHold={isHold}>
          {order.type === "takeaway" && order.status !== "cancelled" && !isHold && (
            <TakeawayPickupCard
              ticketNo={order.ticketNo}
              orderStatus={order.status}
              pickupCode={pickupCode}
              isLoadingPickup={isLoadingPickup}
              pickupMessage={pickupMessage}
              completedAt={order.status === "completed" ? order.updatedAt : null}
            />
          )}
        </OrderTrackingStatusPanel>

        {/* ===================================================================
            3. Chi Tiết Đơn Hàng (Order Detail Snapshot)
           =================================================================== */}
        <OrderTrackingDetails
          order={order}
          ticketDisplay={ticketDisplay}
          formattedTotal={formattedTotal}
          isHold={isHold}
        />

        {/* ===================================================================
            4. Nút Hành Động Đáy (Sticky Footer CTAs)
           =================================================================== */}
        <div className="p-4 bg-white border-t border-[#E9ECEA] space-y-2 sticky bottom-0 z-20 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
          {order.type === "dine_in" && qrCode ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleOrderMore}
                className="h-12 min-h-[48px] rounded-xl text-xs sm:text-sm font-bold bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                aria-label="Gọi thêm món vào bàn này"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Gọi thêm món</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  router.push(`/q/${encodeURIComponent(qrCode)}?view=bill`);
                }}
                className="h-12 min-h-[48px] rounded-xl text-xs sm:text-sm font-bold bg-[#E8F4F0] hover:bg-[#D3EDE4] active:scale-[0.99] text-[#1D725E] border border-[#C6E7DC] flex items-center justify-center gap-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                aria-label="Xem hóa đơn bàn"
              >
                <Receipt className="w-4 h-4" />
                <span>Xem hóa đơn bàn</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleOrderMore}
              className="w-full h-12 min-h-[48px] rounded-xl text-xs sm:text-sm font-bold bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
              aria-label="Gọi thêm món vào bàn này"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Gọi thêm món khác</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
