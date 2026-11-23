"use client";

import React from "react";
import {
  Clock,
  MapPin,
  ShoppingBag,
  Bell,
  PackageCheck,
  FileText,
  AlertCircle,
  Loader2,
  CheckCircle2,
  XCircle,
  Banknote,
} from "lucide-react";
import type { OrderDetail } from "../../../../docs/contracts/types";
import { formatOrderLineVariantLabel } from "@/types/contracts/menu-variants";
import { OwnerStatusBadge } from "../OwnerStatusBadge";
import { isPaymentReviewRequired } from "@/lib/validations/orders";
import { formatReceivedAt } from "./order-time";
import {
  resolveOrderCancellationEligibility,
  CANCELLATION_REASON_LABELS,
  type OwnerOrderCancellationView,
} from "./order-cancellation-types";

import { OrderDetailSkeleton } from "../OwnerTabSkeletons";

export interface OrderDetailPanelProps {
  order: (OrderDetail & { cancellation?: OwnerOrderCancellationView | null }) | null;
  isLoadingDetail?: boolean;
  showFullReceivedAt?: boolean;
  isActionPending?: boolean;
  pendingActionType?: "ready" | "complete" | null;
  pendingActionOrderId?: string | null;
  onMarkReady?: (order: OrderDetail) => Promise<void>;
  onComplete?: (order: OrderDetail) => Promise<void>;
  onVerifyTakeawayPickup?: (order: OrderDetail) => void;
  onOpenCashConfirm?: (order: OrderDetail) => void;
  onOpenCancel?: (order: OrderDetail) => void;
  onCloseMobile?: () => void;
  className?: string;
}

/**
 * OrderDetailPanel — Bảng hiển thị chi tiết đơn hàng cho Chủ quán (P3-G02).
 * - Cột phải ~30% trên Desktop (>=1024px) và dùng trong Sheet/Drawer trên Mobile/Tablet.
 * - Danh sách món, tùy chọn (options), ghi chú riêng và tổng tiền snapshot từ server.
 * - Trạng thái preparing: CTA "Đã làm xong"
 * - Trạng thái ready (Dine-in): CTA "Đã phục vụ ra bàn"
 * - Trạng thái ready (Takeaway): Khóa nút & thông báo xác minh mã nhận món ở Phase 4
 * - Trạng thái accepted / completed / cancelled: Không có nút hành động trái nguyên tắc
 */
export const OrderDetailPanel: React.FC<OrderDetailPanelProps> = ({
  order,
  isLoadingDetail = false,
  showFullReceivedAt = false,
  isActionPending = false,
  pendingActionType = null,
  pendingActionOrderId = null,
  onMarkReady,
  onComplete,
  onVerifyTakeawayPickup,
  onOpenCashConfirm,
  onOpenCancel,
  className = "",
}) => {
  if (isLoadingDetail) {
    return <OrderDetailSkeleton className={className} />;
  }

  if (!order) {
    return (
      <div
        className={`h-full min-h-0 flex flex-col items-center justify-center p-8 text-center text-[#727B77] bg-white rounded-2xl border border-[#E9ECEA] overflow-hidden ${className}`}
      >
        <FileText
          className="w-12 h-12 text-[#E9ECEA] mb-3"
          aria-hidden="true"
        />
        <p className="text-sm font-semibold text-[#1D2522]">
          Chưa chọn đơn hàng
        </p>
        <p className="text-xs text-[#727B77] mt-1 max-w-xs">
          Chọn một đơn từ danh sách bên trái để xem chi tiết các món và thao tác
          chuyển trạng thái.
        </p>
      </div>
    );
  }

  const isDineIn = order.type === "dine_in";
  const isHeld = isPaymentReviewRequired(order);
  const cancellationEligibility = resolveOrderCancellationEligibility(order);
  const canCancelDineIn = cancellationEligibility.canCancel;
  const ticketDisplay =
    order.ticketNo !== null && order.ticketNo !== undefined
      ? `#${String(order.ticketNo).padStart(3, "0")}`
      : `#${order.id.slice(0, 6).toUpperCase()}`;

  const formattedTotal =
    new Intl.NumberFormat("vi-VN").format(order.totalVnd) + " đ";

  return (
    <div
      className={`flex flex-col h-full min-h-0 bg-white rounded-2xl border border-[#E9ECEA] overflow-hidden ${className}`}
    >
      {/* 1. Header chi tiết phiếu đơn */}
      <div className="p-4 border-b border-[#E9ECEA] bg-[#FAFBFB] shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-extrabold text-[#1D2522]">
              {ticketDisplay}
            </h3>
            {isDineIn ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-bold bg-[#E8F4F0] text-[#1D725E] border border-[#C6E7DC]">
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{order.table?.label || "Tại bàn"}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-bold bg-[#F1F3F2] text-[#55605C] border border-[#E9ECEA]">
                <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mang đi</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isHeld && order.status !== "payment_exception" && (order.status as string) !== "exception" && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FEF3F2] text-[#D92D20] border border-[#FECDCA]">
                <AlertCircle
                  className="w-3.5 h-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>Cần đối soát</span>
              </span>
            )}
            <OwnerStatusBadge status={order.status} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-[#727B77] mt-2">
          <span className="flex items-center gap-1 text-[11px]">
            <Clock className="w-3.5 h-3.5 text-[#A0A8A5]" aria-hidden="true" />
            <span>
              {order.acceptedAt || !showFullReceivedAt ? "Tiếp nhận: " : "Tạo lúc: "}
              {showFullReceivedAt
                ? formatReceivedAt(order.acceptedAt || order.createdAt)
                : new Date(order.acceptedAt || order.createdAt).toLocaleTimeString("vi-VN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
            </span>
          </span>

          <span className="text-[11px] font-semibold text-[#55605C]">
            {isDineIn
              ? "Thanh toán tại bàn"
              : isHeld
                ? "Đang đối soát thanh toán"
                : order.paymentStatus === "paid"
                  ? order.paymentMethod === "cash" ||
                    order.payment?.kind === "owner_cash"
                    ? "Đã thanh toán Tiền mặt"
                    : "Đã thanh toán VietQR"
                  : order.cashPaymentRequested
                    ? "Yêu cầu trả tiền mặt"
                    : "Chưa thanh toán"}
          </span>
        </div>
      </div>

      {/* 2. Danh sách món ăn trong phiếu đơn */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 focus:outline-none custom-scrollbar">
        <h4 className="text-xs font-bold text-[#727B77] uppercase tracking-wider">
          Chi tiết món ({order.itemCount} phần)
        </h4>

        <div className="divide-y divide-[#E9ECEA]/80">
          {order.lines && order.lines.length > 0 ? (
            order.lines.map((line) => {
              const formattedLineTotal =
                new Intl.NumberFormat("vi-VN").format(line.lineTotalVnd) + " đ";

              return (
                <div key={line.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <span className="w-6 h-6 rounded-md bg-[#F7F8F7] text-[#1D725E] font-bold text-xs flex items-center justify-center shrink-0 border border-[#E9ECEA]">
                        {line.quantity}×
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-[#1D2522] leading-tight truncate">
                          {formatOrderLineVariantLabel(
                            line.name,
                            line.variantName,
                          )}
                        </p>
                        {line.options && line.options.length > 0 && (
                          <p className="text-[11px] text-[#727B77] mt-0.5">
                            {line.options.map((o) => o.name).join(", ")}
                          </p>
                        )}
                        {line.note && (
                          <p className="text-[11px] text-[#8A4D00] bg-[#FEF6EE] px-2 py-0.5 rounded-md mt-1 inline-block border border-[#F9DBAF]">
                            Ghi chú: {line.note}
                          </p>
                        )}
                      </div>
                    </div>

                    <span className="text-xs font-semibold text-[#1D2522] shrink-0 pt-0.5">
                      {formattedLineTotal}
                    </span>
                  </div>
                </div>
              );
            })
          ) : (
            <p className="text-xs text-[#727B77] py-2">
              Không có chi tiết dòng món
            </p>
          )}
        </div>

        {/* Ghi chú chung của toàn đơn */}
        {order.note && (
          <div className="mt-3 p-3 bg-[#FEF6EE] border border-[#F9DBAF] rounded-xl text-xs text-[#8A4D00]">
            <p className="font-bold flex items-center gap-1 mb-0.5">
              <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ghi chú từ khách:</span>
            </p>
            <p className="mt-0.5">{order.note}</p>
          </div>
        )}
      </div>

      {/* 3. Tóm tắt tổng tiền & Hành động chuyển trạng thái chuẩn */}
      <div className="p-4 border-t border-[#E9ECEA] bg-[#FAFBFB] space-y-3 shrink-0">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-[#727B77]">Tổng tiền:</span>
          <span className="text-lg font-extrabold text-[#1D725E]">
            {formattedTotal}
          </span>
        </div>

        {/* =====================================================================
            HÀNH ĐỘNG HỢP LỆ THEO TỪNG TRẠNG THÁI (P3-G02 / P3-C02)
            F08 / P4-C04: Nếu đơn đang bị tạm giữ đối soát thanh toán (isHeld),
            máy chủ chặn toàn bộ chuyển trạng thái (409 PAYMENT_REVIEW_REQUIRED).
            Khóa nút và hiển thị cảnh báo đối soát.
           ===================================================================== */}

        {isHeld ? (
          <div className="p-3.5 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] space-y-1.5 text-xs text-[#D92D20]">
            <div className="flex items-center gap-2 font-bold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Đơn hàng đang bị tạm giữ để đối soát thanh toán</span>
            </div>
            <p className="text-[11px] text-[#55605C] leading-relaxed">
              Đơn hàng này phát sinh bất thường đối soát từ cổng thanh toán
              (paymentReviewRequired). Máy chủ chặn toàn bộ thao tác chế biến và
              giao món (PAYMENT_REVIEW_REQUIRED). Vui lòng kiểm tra sao kê ngân
              hàng của quán trước khi tiếp tục.
            </p>
          </div>
        ) : (
          <>
            {/* 1. Trạng thái ACCEPTED: Tuyệt đối không có nút per-card Start */}
            {order.status === "accepted" && (
              <div className="space-y-2">
                <div className="p-3 rounded-xl bg-[#F1F3F2] text-[#55605C] text-xs leading-relaxed text-center">
                  Đơn đang chờ làm. Bấm{" "}
                  <strong>&ldquo;Nhận đơn tiếp theo&rdquo;</strong> ở danh sách để
                  tiếp nhận theo đúng thứ tự.
                </div>
                {canCancelDineIn && (
                  <button
                    type="button"
                    disabled={isActionPending}
                    onClick={() => onOpenCancel?.(order)}
                    className="w-full min-h-[44px] py-2.5 px-3 rounded-xl border border-[#FECDCA] text-[#D92D20] bg-white hover:bg-[#FEF3F2] active:scale-[0.99] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D92D20] disabled:opacity-50"
                    aria-label={`Hủy đơn hàng ${ticketDisplay}`}
                    data-testid="order-detail-cancel-button"
                  >
                    <span>Hủy đơn</span>
                  </button>
                )}
              </div>
            )}

            {/* 2. Trạng thái PREPARING: Nút "Đã làm xong" */}
            {order.status === "preparing" && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isActionPending}
                  onClick={() => onMarkReady?.(order)}
                  className="w-full h-12 bg-[#35977D] hover:bg-[#1D725E] active:scale-[0.99] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] disabled:opacity-50"
                  aria-label="Đánh dấu món đã làm xong và sẵn sàng phục vụ"
                  data-testid="order-detail-ready-button"
                >
                  {isActionPending && pendingActionType === "ready" && (!pendingActionOrderId || pendingActionOrderId === order.id) ? (
                    <>
                      <Loader2
                        className="w-4 h-4 animate-spin text-white"
                        aria-hidden="true"
                      />
                      <span>Đang cập nhật...</span>
                    </>
                  ) : (
                    <>
                      <Bell className="w-4 h-4" aria-hidden="true" />
                      <span>Đã làm xong (Chuyển sang Sẵn sàng)</span>
                    </>
                  )}
                </button>
                {canCancelDineIn && (
                  <button
                    type="button"
                    disabled={isActionPending}
                    onClick={() => onOpenCancel?.(order)}
                    className="w-full min-h-[44px] py-2.5 px-3 rounded-xl border border-[#FECDCA] text-[#D92D20] bg-white hover:bg-[#FEF3F2] active:scale-[0.99] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D92D20] disabled:opacity-50"
                    aria-label={`Hủy đơn hàng ${ticketDisplay}`}
                    data-testid="order-detail-cancel-button"
                  >
                    <span>Hủy đơn</span>
                  </button>
                )}
              </div>
            )}

            {/* 3. Trạng thái READY: Phục vụ */}
            {order.status === "ready" && isDineIn && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isActionPending}
                  onClick={() => onComplete?.(order)}
                  className="w-full h-12 bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] disabled:opacity-50"
                  aria-label="Xác nhận đã phục vụ món ra bàn"
                >
                  {isActionPending && pendingActionType === "complete" && (!pendingActionOrderId || pendingActionOrderId === order.id) ? (
                    <>
                      <Loader2
                        className="w-4 h-4 animate-spin text-white"
                        aria-hidden="true"
                      />
                      <span>Đang cập nhật...</span>
                    </>
                  ) : (
                    <>
                      <PackageCheck className="w-4 h-4" aria-hidden="true" />
                      <span>Đã phục vụ ra bàn (Hoàn thành)</span>
                    </>
                  )}
                </button>
                {canCancelDineIn && (
                  <button
                    type="button"
                    disabled={isActionPending}
                    onClick={() => onOpenCancel?.(order)}
                    className="w-full min-h-[44px] py-2.5 px-3 rounded-xl border border-[#FECDCA] text-[#D92D20] bg-white hover:bg-[#FEF3F2] active:scale-[0.99] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D92D20] disabled:opacity-50"
                    aria-label={`Hủy đơn hàng ${ticketDisplay}`}
                    data-testid="order-detail-cancel-button"
                  >
                    <span>Hủy đơn</span>
                  </button>
                )}
              </div>
            )}

            {/* Takeaway Ready: Kích hoạt CTA Xác minh mã & Giao món */}
            {order.status === "ready" && !isDineIn && (
              <button
                type="button"
                disabled={isActionPending}
                onClick={() => onVerifyTakeawayPickup?.(order)}
                className="w-full h-12 bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] disabled:opacity-50"
                aria-label="Xác minh mã nhận món và hoàn tất giao món"
              >
                <PackageCheck className="w-4 h-4" aria-hidden="true" />
                <span>Xác minh nhận món & Giao đơn</span>
              </button>
            )}

            {/* 4. Trạng thái COMPLETED: Read-only */}
            {order.status === "completed" && (
              <div className="p-3 rounded-xl bg-[#EAF5EA] text-[#1E561E] text-xs font-bold text-center flex items-center justify-center gap-1.5 border border-[#C2E4C2]">
                <CheckCircle2 className="w-4 h-4 text-[#1E561E]" />
                <span>Đơn hàng đã hoàn tất phục vụ</span>
              </div>
            )}

            {/* 5. Trạng thái CANCELLED: Read-only kèm thông tin audit */}
            {order.status === "cancelled" && (
              <div className="p-3.5 rounded-xl bg-[#FEF3F2] text-[#D92D20] text-xs border border-[#FECDCA] space-y-2">
                <div className="font-bold flex items-center justify-center gap-1.5">
                  <XCircle className="w-4 h-4 text-[#D92D20]" />
                  <span>Đơn hàng này đã bị hủy</span>
                </div>
                {order.cancellation?.record && (
                  <div className="text-[11px] text-[#55605C] bg-white/80 p-2.5 rounded-lg border border-[#FECDCA]/60 space-y-1">
                    <p>
                      <strong className="text-[#1D2522]">Lý do:</strong>{" "}
                      {CANCELLATION_REASON_LABELS[order.cancellation.record.reasonCode] ||
                        order.cancellation.record.reasonCode}
                    </p>
                    {order.cancellation.record.note && (
                      <p>
                        <strong className="text-[#1D2522]">Ghi chú:</strong>{" "}
                        {order.cancellation.record.note}
                      </p>
                    )}
                    {order.cancellation.record.cancelledAt && (
                      <p className="text-[10px] text-[#727B77]">
                        Thời gian:{" "}
                        {new Date(order.cancellation.record.cancelledAt).toLocaleString(
                          "vi-VN"
                        )}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 6. Trạng thái PAYMENT_EXCEPTION: Đối soát (Không có nút Force Paid) */}
            {order.status === "payment_exception" && (
              <div className="p-3.5 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] space-y-1.5 text-xs text-[#D92D20]">
                <div className="flex items-center gap-2 font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Giao dịch cần đối soát thanh toán</span>
                </div>
                <p className="text-[11px] text-[#55605C] leading-relaxed">
                  Thanh toán của đơn này chưa khớp hoặc phát sinh ngoại lệ từ
                  cổng thanh toán. Vui lòng đối soát tài khoản ngân hàng của
                  quán trước khi tiếp tục. Không có quyền cưỡng chế hoàn thành
                  (No Force Paid).
                </p>
              </div>
            )}

            {/* 7. Trạng thái PENDING_PAYMENT */}
            {order.status === "pending_payment" && (
              <div className="p-3.5 rounded-xl bg-[#FAFBFB] border border-[#E9ECEA] space-y-2.5 text-xs text-[#55605C]">
                <div className="flex items-center gap-2 font-bold text-[#1D2522]">
                  <Clock className="w-4 h-4 text-[#727B77] shrink-0" />
                  <span>
                    {order.cashPaymentRequested
                      ? "Khách yêu cầu thanh toán tiền mặt"
                      : "Đang chờ khách thanh toán VietQR"}
                  </span>
                </div>
                <p className="text-[11px] text-[#727B77] leading-relaxed">
                  {order.cashPaymentRequested
                    ? "Khách hàng đã chọn thanh toán tiền mặt tại quầy. Hãy thu đủ tiền thực tế trước khi bấm xác nhận."
                    : "Đơn hàng này chưa được xác nhận thanh toán. Hệ thống sẽ tự động đưa đơn vào hàng đợi chế biến ngay khi nhận được thanh toán hợp lệ."}
                </p>

                {/* CTA Xác nhận đã nhận tiền mặt cho đơn Mang đi */}
                {order.type === "takeaway" &&
                  order.canConfirmCash !== false && (
                    <button
                      type="button"
                      disabled={isActionPending}
                      onClick={() => onOpenCashConfirm?.(order)}
                      className="w-full mt-1.5 py-2.5 px-3 rounded-xl bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-all disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                    >
                      <Banknote className="w-4 h-4" />
                      <span>Xác nhận đã nhận tiền mặt</span>
                    </button>
                  )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
